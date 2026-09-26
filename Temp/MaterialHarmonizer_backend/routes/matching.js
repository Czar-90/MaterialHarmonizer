const express = require('express');
const router = express.Router();

const { callPythonMatchingEngine } = require('../utils/pythonBridge');
const { query } = require('../config/database');

/**
 * POST /api/match-materials
 * Triggers the Python 4-layer matching engine
 */
router.post('/match-materials', async (req, res) => {
  try {
    let materials = [];

    // Validate request body
    if (req.body.materials) {
      if (!Array.isArray(req.body.materials)) {
        return res.status(400).json({ success: false, error: 'materials must be an array' });
      }
      materials = req.body.materials;
    } else {
      const result = await query('SELECT * FROM source_materials ORDER BY created_at DESC', []);
      materials = result.rows;
    }

    if (materials.length === 0) {
      return res.status(400).json({ success: false, error: 'No materials to match. Upload a CSV first.' });
    }

    console.log(`[Matching] Starting match for ${materials.length} materials...`);

    // Normalize material format for Python engine
    const pythonInput = materials.map(m => ({
      id: m.id,
      code: m.material_code,
      desc: m.description,
      cpse: m.cpse_name,
      specs: m.specifications || ''
    }));

    let matches = [];
    try {
      matches = await callPythonMatchingEngine(pythonInput);
    } catch (engineError) {
      console.error('[Matching Engine Error]', engineError.message);
      return res.status(500).json({ success: false, error: 'Python matching engine failed.' });
    }

    if (!Array.isArray(matches)) {
      return res.status(500).json({ success: false, error: 'Invalid response format from matching engine.' });
    }

    console.log(`[Matching] Found ${matches.length} potential matches`);

    let savedMatches = [];
    let stats = {
      candidatesGenerated: matches.length,
      savedCandidates: 0,
      routingBreakdown: {
        suggest_merge: 0,
        human_review: 0,
        discarded: 0
      }
    };
    
    await query('BEGIN', []);
    
    // 1. Pre-process matches
    const validMatches = [];
    for (const match of matches) {
      const m1_id = parseInt(match.material1_id, 10);
      const m2_id = parseInt(match.material2_id, 10);
      const score = parseFloat(match.match_score);

      if (isNaN(m1_id) || isNaN(m2_id) || m1_id === m2_id || isNaN(score) || !isFinite(score) || score < 0 || score > 1) {
        stats.routingBreakdown.discarded++;
        continue;
      }

      const mat1_id = Math.min(m1_id, m2_id);
      const mat2_id = Math.max(m1_id, m2_id);

      let routing_action;
      if (score >= 0.85) {
        routing_action = 'suggest_merge';
        stats.routingBreakdown.suggest_merge++;
      } else if (score >= 0.70) {
        routing_action = 'human_review';
        stats.routingBreakdown.human_review++;
      } else {
        stats.routingBreakdown.discarded++;
        continue;
      }

      const matchLayer = match.match_layer || match.layer || 'unknown';
      const matchReason = match.match_reason || match.reason || 'No reason provided';
      const proposedCode = match.proposed_code || null;

      validMatches.push({
        ...match,
        mat1_id,
        mat2_id,
        score,
        routing_action,
        matchLayer,
        matchReason,
        proposedCode
      });
    }

    // 2. Batch Bulk Insert
    const BATCH_SIZE = 2000;
    for (let i = 0; i < validMatches.length; i += BATCH_SIZE) {
      const batch = validMatches.slice(i, i + BATCH_SIZE);
      
      let valuePlaceholders = [];
      let values = [];
      let paramIndex = 1;

      for (const m of batch) {
        valuePlaceholders.push(`($${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++})`);
        values.push(
          m.mat1_id, m.mat2_id, m.score, m.matchLayer, m.matchReason, m.routing_action,
          'pending', null, m.proposedCode, null, null, null
        );
      }

      const insertQuery = `
        INSERT INTO match_candidates (material1_id, material2_id, match_score, match_layer, match_reason, routing_action, review_status, human_decision, proposed_national_code, reviewer_identifier, notes, reviewed_at)
        VALUES ${valuePlaceholders.join(', ')}
        ON CONFLICT (material1_id, material2_id) DO NOTHING
        RETURNING *
      `;

      const result = await query(insertQuery, values);

      if (result.rows.length > 0) {
        let auditPlaceholders = [];
        let auditValues = [];
        let auditParamIndex = 1;

        for (const insertedMatch of result.rows) {
          stats.savedCandidates++;

          // Match back to the original payload to preserve extra codes for response
          const originalMatch = batch.find(bm => bm.mat1_id === insertedMatch.material1_id && bm.mat2_id === insertedMatch.material2_id);

          if (originalMatch) {
            savedMatches.push({
              ...insertedMatch,
              material1_code: originalMatch.material1_code || '',
              material1_desc: originalMatch.material1_desc || '',
              material2_code: originalMatch.material2_code || '',
              material2_desc: originalMatch.material2_desc || ''
            });
          }

          auditPlaceholders.push(`($${auditParamIndex++}, $${auditParamIndex++}, $${auditParamIndex++}, $${auditParamIndex++})`);
          auditValues.push(
            'MATCH_CREATED',
            insertedMatch.id,
            'system',
            JSON.stringify({ score: insertedMatch.match_score, routing_action: insertedMatch.routing_action, match_layer: insertedMatch.match_layer })
          );
        }

        const auditQuery = `
          INSERT INTO audit_logs (action_type, match_candidate_id, actor, details)
          VALUES ${auditPlaceholders.join(', ')}
        `;
        await query(auditQuery, auditValues);
      }
    }

    await query('COMMIT', []);

    // 6. Matching Result Response Format
    return res.json({
      success: true,
      candidatesGenerated: stats.candidatesGenerated,
      savedCandidates: stats.savedCandidates,
      routingBreakdown: stats.routingBreakdown,
      matches: savedMatches
    });

  } catch (error) {
    await query('ROLLBACK', []).catch(() => {});
    console.error('[Matching Error]', error.message);
    return res.status(500).json({ success: false, error: 'Database transaction failed during matching.' });
  }
});

/**
 * GET /api/matches
 * Retrieve match results with optional status filter
 */
router.get('/matches', async (req, res) => {
  try {
    const { status, limit = 200 } = req.query;

    let sql = `
      SELECT m.*,
        mat1.material_code AS material1_code, mat1.description AS material1_desc, mat1.cpse_name AS material1_cpse,
        mat2.material_code AS material2_code, mat2.description AS material2_desc, mat2.cpse_name AS material2_cpse
      FROM match_candidates m
      LEFT JOIN source_materials mat1 ON m.material1_id = mat1.id
      LEFT JOIN source_materials mat2 ON m.material2_id = mat2.id
    `;
    const params = [];

    if (status && status !== 'all') {
      sql += ' WHERE m.review_status = $1';
      params.push(status);
    }

    sql += ` ORDER BY m.match_score DESC LIMIT $${params.length + 1}`;
    params.push(parseInt(limit));

    const result = await query(sql, params);
    return res.json({ success: true, count: result.rows.length, matches: result.rows });

  } catch (error) {
    console.error('[Matches GET Error]', error.message);
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
