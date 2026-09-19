const express = require('express');
const router = express.Router();

const { callPythonMatchingEngine } = require('../utils/pythonBridge');
const { query } = require('../config/database');
const memoryStore = require('../utils/memoryStore');

/**
 * POST /api/match-materials
 * Triggers the Python 4-layer matching engine
 */
router.post('/match-materials', async (req, res) => {
  try {
    let materials = [];

    // Accept materials directly from request body OR load from DB
    if (req.body.materials && req.body.materials.length > 0) {
      materials = req.body.materials;
    } else {
      try {
        const result = await query('SELECT * FROM materials ORDER BY created_at DESC LIMIT 500', []);
        materials = result.rows;
      } catch (dbError) {
        materials = memoryStore.materials;
      }
    }

    if (materials.length === 0) {
      return res.status(400).json({ success: false, error: 'No materials to match. Upload a CSV first.' });
    }

    console.log(`[Matching] Starting match for ${materials.length} materials...`);

    const pythonInput = materials.map(m => ({
      id: m.id || m.original_code,
      code: m.original_code,
      desc: m.description,
      cpse: m.cpse,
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
        auto_merge: 0,
        human_review: 0,
        discarded: 0
      }
    };

    try {
      await query('BEGIN', []);

      // 1. Pre-process matches
      const validMatches = [];
      for (const match of matches) {
        const mat1 = materials.find(m => (m.id || m.original_code) == match.material1_id);
        const mat2 = materials.find(m => (m.id || m.original_code) == match.material2_id);
        if (!mat1 || !mat2) continue;

        const m1_id = parseInt(mat1.id, 10);
        const m2_id = parseInt(mat2.id, 10);
        const score = parseFloat(match.match_score);

        if (isNaN(m1_id) || isNaN(m2_id) || m1_id === m2_id || isNaN(score)) {
          stats.routingBreakdown.discarded++;
          continue;
        }

        const mat1_id = Math.min(m1_id, m2_id);
        const mat2_id = Math.max(m1_id, m2_id);

        let status = 'pending';
        if (score >= 0.85) {
          stats.routingBreakdown.auto_merge++;
          // Currently keeping as pending for review based on user req, 
          // or could be auto-approved based on business rules.
        } else if (score >= 0.70) {
          stats.routingBreakdown.human_review++;
        } else {
          stats.routingBreakdown.discarded++;
          continue;
        }

        validMatches.push({
          ...match,
          mat1_id, mat2_id, score, status, mat1, mat2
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
          valuePlaceholders.push(`($${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++})`);
          values.push(
            m.mat1_id, m.mat2_id, m.score, m.reason || m.match_reason, 
            m.layer || m.match_layer || 'fuzzy', m.status, m.proposed_code || m.recommended_code || null
          );
        }

        if (values.length > 0) {
          const insertQuery = `
            INSERT INTO matches (material1_id, material2_id, match_score, match_reason, match_layer, status, proposed_standard_code)
            VALUES ${valuePlaceholders.join(', ')}
            ON CONFLICT (material1_id, material2_id) DO NOTHING
            RETURNING *
          `;

          const result = await query(insertQuery, values);

          if (result.rows.length > 0) {
            for (const insertedMatch of result.rows) {
              stats.savedCandidates++;
              const originalMatch = batch.find(bm => bm.mat1_id === insertedMatch.material1_id && bm.mat2_id === insertedMatch.material2_id);

              savedMatches.push({
                ...insertedMatch,
                material1_code: originalMatch.mat1.original_code,
                material1_desc: originalMatch.mat1.description,
                material2_code: originalMatch.mat2.original_code,
                material2_desc: originalMatch.mat2.description,
                action: originalMatch.action
              });
            }
          }
        }
      }

      await query('COMMIT', []);
    } catch (dbError) {
      await query('ROLLBACK', []).catch(() => {});
      console.warn('DB unavailable or transaction failed, using memory store fallback', dbError.message);
      
      savedMatches = matches.map(m => {
        const mat1 = materials.find(ma => (ma.id || ma.original_code) == m.material1_id);
        const mat2 = materials.find(ma => (ma.id || ma.original_code) == m.material2_id);
        
        const m1_id = parseInt(mat1?.id, 10) || 0;
        const m2_id = parseInt(mat2?.id, 10) || 1;
        
        return {
          ...m,
          id: memoryStore.nextMatchId++,
          material1_id: Math.min(m1_id, m2_id),
          material2_id: Math.max(m1_id, m2_id),
          status: 'pending',
          created_at: new Date()
        };
      });
      memoryStore.matches.push(...savedMatches);
      stats.savedCandidates = savedMatches.length;
    }

    return res.json({
      success: true,
      matchCount: savedMatches.length,
      stats: stats,
      matches: savedMatches
    });

  } catch (error) {
    console.error('[Matching Error]', error.message);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/matches
 * Retrieve match results with optional status filter
 */
router.get('/matches', async (req, res) => {
  try {
    const { status, limit = 200 } = req.query;

    try {
      let sql = `
        SELECT m.*,
          mat1.original_code AS material1_code, mat1.description AS material1_desc, mat1.cpse AS material1_cpse,
          mat2.original_code AS material2_code, mat2.description AS material2_desc, mat2.cpse AS material2_cpse
        FROM matches m
        LEFT JOIN materials mat1 ON m.material1_id = mat1.id
        LEFT JOIN materials mat2 ON m.material2_id = mat2.id
      `;
      const params = [];

      if (status && status !== 'all') {
        sql += ' WHERE m.status = $1';
        params.push(status);
      }

      sql += ` ORDER BY m.match_score DESC LIMIT ${parseInt(limit)}`;

      const result = await query(sql, params);
      return res.json({ success: true, count: result.rows.length, matches: result.rows });

    } catch (dbError) {
      let mats = memoryStore.matches;
      if (status && status !== 'all') {
        mats = mats.filter(m => m.status === status);
      }
      return res.json({ success: true, count: mats.length, matches: mats.slice(0, limit) });
    }

  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
