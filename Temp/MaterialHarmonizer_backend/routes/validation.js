const express = require('express');
const router = express.Router();
const { query } = require('../config/database');

/**
 * POST /api/validate-match
 * Human approval workflow: 'merged' or 'separated' decision on a candidate
 */
router.post('/validate-match', async (req, res) => {
  const { matchId, decision, action, notes, approvedBy, reviewer_identifier } = req.body;

  // Support both old and new terminology
  const finalDecision = decision || action;
  const reviewer = reviewer_identifier || approvedBy || 'system';

  if (!matchId || !finalDecision) {
    return res.status(400).json({ success: false, error: 'matchId and decision are required' });
  }

  const validDecisions = ['merged', 'separated'];
  if (!validDecisions.includes(finalDecision)) {
    return res.status(400).json({ success: false, error: `decision must be one of: ${validDecisions.join(', ')}` });
  }

  try {
    await query('BEGIN', []);

    // 1. Verify candidate exists and is pending
    const checkRes = await query(
      `SELECT m.*, sm1.national_catalog_id as nc1_id, sm2.national_catalog_id as nc2_id,
              sm1.description as desc1, sm1.specifications as specs1,
              sm2.description as desc2, sm2.specifications as specs2
       FROM match_candidates m
       JOIN source_materials sm1 ON m.material1_id = sm1.id
       JOIN source_materials sm2 ON m.material2_id = sm2.id
       WHERE m.id = $1 FOR UPDATE`, 
      [matchId]
    );

    if (checkRes.rows.length === 0) {
      await query('ROLLBACK', []);
      return res.status(404).json({ success: false, error: 'Match candidate not found or source materials missing' });
    }

    const candidate = checkRes.rows[0];

    // Completed Review Protection
    if (candidate.review_status !== 'pending') {
      await query('ROLLBACK', []);
      return res.status(400).json({ success: false, error: 'Candidate has already been reviewed' });
    }

    // 2. Update the candidate decision
    const result = await query(
      `UPDATE match_candidates
       SET human_decision = $1, review_status = 'completed', reviewed_at = NOW(), reviewer_identifier = $2, notes = $3
       WHERE id = $4
       RETURNING *`,
      [finalDecision, reviewer, notes || null, matchId]
    );

    const updatedCandidate = result.rows[0];

    // Audit log for the decision
    const action_type = finalDecision === 'merged' ? 'HUMAN_MERGE' : 'HUMAN_SEPARATE';
    await query(
      `INSERT INTO audit_logs (action_type, match_candidate_id, actor, details)
       VALUES ($1, $2, $3, $4)`,
      [action_type, matchId, reviewer, JSON.stringify({ decision: finalDecision, notes: notes || '' })]
    );

    let assignedNationalCatalogId = null;
    let catalogStatusMsg = '';

    // 3. National Catalog Assignment Workflow (Only if 'merged')
    if (finalDecision === 'merged') {
      const { nc1_id, nc2_id, desc1, specs1 } = candidate;

      if (nc1_id && nc2_id) {
        if (nc1_id === nc2_id) {
          // Idempotent / already merged
          assignedNationalCatalogId = nc1_id;
          catalogStatusMsg = 'Both materials already belong to the same national catalog.';
        } else {
          // Conflict: Refuse to silently combine two different national catalogs
          await query('ROLLBACK', []);
          return res.status(409).json({
            success: false,
            error: 'Conflict: Materials belong to different national catalogs. Manual catalog merging required.'
          });
        }
      } else if (nc1_id || nc2_id) {
        // Reuse the existing one
        assignedNationalCatalogId = nc1_id || nc2_id;
        catalogStatusMsg = 'Reused existing national catalog.';
      } else {
        // Create new catalog entry
        // Use a safe sequence logic: insert with a temp code, capture ID, then update it to NAT-0000X
        const tempCode = 'TEMP-' + Math.random().toString(36).substr(2, 9);
        const stdDesc = desc1;
        const stdSpecs = specs1 || null;

        const insertCatRes = await query(
          `INSERT INTO national_catalog (national_code, standard_description, standard_specifications)
           VALUES ($1, $2, $3) RETURNING id`,
          [tempCode, stdDesc, stdSpecs]
        );
        assignedNationalCatalogId = insertCatRes.rows[0].id;
        
        const natCode = 'NAT-' + String(assignedNationalCatalogId).padStart(5, '0');
        await query(
          `UPDATE national_catalog SET national_code = $1 WHERE id = $2`,
          [natCode, assignedNationalCatalogId]
        );

        // Audit log for catalog creation
        await query(
          `INSERT INTO audit_logs (action_type, national_catalog_id, actor, details)
           VALUES ($1, $2, $3, $4)`,
          ['NATIONAL_CATALOG_CREATED', assignedNationalCatalogId, 'system', JSON.stringify({ national_code: natCode })]
        );
        
        catalogStatusMsg = `Created new national catalog ${natCode}.`;
      }

      // Update source materials to link to the national catalog
      if (assignedNationalCatalogId) {
        await query(
          `UPDATE source_materials SET national_catalog_id = $1 WHERE id IN ($2, $3)`,
          [assignedNationalCatalogId, candidate.material1_id, candidate.material2_id]
        );

        // Audit log for mapping
        await query(
          `INSERT INTO audit_logs (action_type, source_material_id, national_catalog_id, match_candidate_id, actor, details)
           VALUES ($1, $2, $3, $4, $5, $6), ($1, $7, $3, $4, $5, $6)`,
          [
            'MATERIAL_MAPPED_TO_CATALOG', 
            candidate.material1_id, 
            assignedNationalCatalogId, 
            matchId,
            reviewer, 
            JSON.stringify({}),
            candidate.material2_id
          ]
        );
      }
    }

    await query('COMMIT', []);

    return res.json({ 
      success: true, 
      message: `Match successfully recorded as ${finalDecision}. ${catalogStatusMsg}`.trim(), 
      match: updatedCandidate,
      national_catalog_id: assignedNationalCatalogId
    });

  } catch (error) {
    await query('ROLLBACK', []).catch(() => {});
    console.error('Validation error:', error.message);
    return res.status(500).json({ success: false, error: 'Database transaction failed during validation' });
  }
});

/**
 * GET /api/audit-log
 * Return recent audit trail entries
 */
router.get('/audit-log', async (req, res) => {
  try {
    const { limit = 50 } = req.query;
    
    const result = await query(
      'SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT $1', 
      [parseInt(limit, 10) || 50]
    );
    
    return res.json({ success: true, logs: result.rows });
  } catch (error) {
    console.error('Audit log error:', error.message);
    return res.status(500).json({ success: false, error: 'Database error fetching audit logs' });
  }
});

/**
 * GET /api/national-catalog
 * Return a national catalog item along with its mapped source materials
 */
router.get('/national-catalog', async (req, res) => {
  try {
    const { id, code } = req.query;
    
    if (!id && !code) {
      return res.status(400).json({ success: false, error: 'Provide either id or code query parameter' });
    }

    let catalogRes;
    if (id) {
      catalogRes = await query('SELECT * FROM national_catalog WHERE id = $1', [id]);
    } else {
      catalogRes = await query('SELECT * FROM national_catalog WHERE national_code = $1', [code]);
    }

    if (catalogRes.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'National catalog entry not found' });
    }

    const catalog = catalogRes.rows[0];

    const sourceRes = await query(
      `SELECT id, material_code, description, cpse_name, sector, specifications, uom, quantity, supplier 
       FROM source_materials 
       WHERE national_catalog_id = $1
       ORDER BY cpse_name, material_code`, 
      [catalog.id]
    );

    return res.json({
      success: true,
      national_catalog: {
        ...catalog,
        source_materials: sourceRes.rows
      }
    });

  } catch (error) {
    console.error('National catalog fetch error:', error.message);
    return res.status(500).json({ success: false, error: 'Database error fetching national catalog' });
  }
});

module.exports = router;
