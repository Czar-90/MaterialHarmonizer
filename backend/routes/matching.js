const express = require('express');
const router = express.Router();

const { callPythonMatchingEngine, submitMatchingJob, getJobStatus, isServiceHealthy } = require('../utils/pythonBridge');
const { query } = require('../config/database');
const memoryStore = require('../utils/memoryStore');

/**
 * POST /api/match-materials
 * Triggers the matching engine.
 *
 * Two modes:
 *   1. If ?async=true or body.async=true → returns { job_id } immediately (frontend polls)
 *   2. Otherwise → backward-compatible synchronous response (blocks until done)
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

    // ── Async mode: return job_id immediately ──
    const isAsync = req.query.async === 'true' || req.body.async === true;

    if (isAsync) {
      try {
        const healthy = await isServiceHealthy();
        if (!healthy) {
          return res.status(503).json({
            success: false,
            error: 'Matching service is not running. Start it with: python service.py'
          });
        }

        const { job_id, total_rows } = await submitMatchingJob(pythonInput);
        console.log(`[Matching] Async job ${job_id.slice(0, 8)} submitted for ${total_rows} materials`);

        return res.json({
          success: true,
          async: true,
          job_id: job_id,
          total_rows: total_rows,
          poll_url: `/api/match-materials/jobs/${job_id}`,
        });
      } catch (err) {
        console.error('[Matching] Failed to submit async job:', err.message);
        return res.status(500).json({ success: false, error: err.message });
      }
    }

    // ── Sync mode (backward compat): block until complete ──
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

    // ── Save to DB ──
    const { matchCount, stats } = await saveMatchesToDB(matches, materials);

    // Never return the full matches array — fetch via GET /api/matches
    return res.json({
      success: true,
      matchCount,
      stats,
      matches: []   // intentionally empty — avoids browser OOM on large datasets
    });

  } catch (error) {
    console.error('[Matching Error]', error.message);
    return res.status(500).json({ success: false, error: error.message });
  }
});


/**
 * GET /api/match-materials/jobs/:id
 * Poll async job status. When complete, saves matches to DB and returns them.
 */
router.get('/match-materials/jobs/:id', async (req, res) => {
  try {
    const job = await getJobStatus(req.params.id);

    if (job.status === 'complete' && job.result) {
      const clusters = job.result.clusters || [];
      const singletons = job.result.singletons || [];

      // Save to DB (fire-and-forget idempotent)
      const { matchCount, stats } = await saveMatchesToDBDirect(clusters, singletons);

      // Never return the full array — avoids browser OOM
      return res.json({
        success: true,
        status: 'complete',
        matchCount,
        stats: job.result.stats || stats,
        summary: job.result.summary || {},
        clusters: [],  // intentionally empty — fetch via GET /api/matches
        singletons: []
      });
    }

    // Still processing or failed
    return res.json({
      success: true,
      status: job.status,
      progress: job.progress || 0,
      stage: job.stage || '',
      detail: job.detail || '',
      total_rows: job.total_rows || 0,
    });

  } catch (error) {
    if (error.message.includes('not found')) {
      return res.status(404).json({ success: false, error: 'Job not found' });
    }
    return res.status(500).json({ success: false, error: error.message });
  }
});


/**
 * GET /api/match-materials/jobs
 * List all jobs (for dashboard/monitoring)
 */
router.get('/match-materials/jobs', async (req, res) => {
  try {
    const healthy = await isServiceHealthy();
    if (!healthy) {
      return res.json({ success: true, jobs: [], service_status: 'offline' });
    }

    const { default: fetch } = await import('node-fetch').catch(() => ({ default: null }));
    // Use the bridge function to list jobs
    const http = require('http');
    const SERVICE_URL = process.env.MATRIX_SERVICE_URL || 'http://localhost:8100';

    return new Promise((resolve) => {
      http.get(`${SERVICE_URL}/jobs`, (resp) => {
        let data = '';
        resp.on('data', chunk => { data += chunk; });
        resp.on('end', () => {
          try {
            const parsed = JSON.parse(data);
            res.json({ success: true, ...parsed, service_status: 'online' });
          } catch {
            res.json({ success: true, jobs: [], service_status: 'error' });
          }
          resolve();
        });
      }).on('error', () => {
        res.json({ success: true, jobs: [], service_status: 'offline' });
        resolve();
      });
    });
  } catch (error) {
    return res.json({ success: true, jobs: [], service_status: 'error' });
  }
});


/**
 * GET /api/matches
 * Retrieve match results (now returns clusters for v4)
 */
router.get('/matches', async (req, res) => {
  try {
    const { limit = 200 } = req.query;

    let clusters = memoryStore.clusters || [];
    let singletons = memoryStore.singletons || [];

    // Filter by status if needed
    if (req.query.status && req.query.status !== 'all') {
      clusters = clusters.filter(c => c.status === req.query.status);
    }
    
    // Sort clusters by member count descending
    clusters.sort((a, b) => b.member_count - a.member_count);

    return res.json({ 
      success: true, 
      count: clusters.length, 
      clusters: clusters.slice(0, parseInt(limit)),
      singletons: singletons.slice(0, parseInt(limit))
    });

  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});


// ── DB helpers ──────────────────────────────────────────────────────────────

/**
 * Save matches to PostgreSQL using batch INSERT (same as original, extracted to helper)
 */
async function saveMatchesToDB(matches, materials) {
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
          RETURNING id
        `;
        const result = await query(insertQuery, values);
        stats.savedCandidates += result.rows.length;
      }
    }

    await query('COMMIT', []);
  } catch (dbError) {
    await query('ROLLBACK', []).catch(() => {});
    console.warn('DB unavailable or transaction failed, using memory store fallback', dbError.message);
    
    // Fallback: store up to 1000 in memory so UI isn't empty
    const fallbackMatches = matches.slice(0, 1000).map(m => ({
      ...m,
      id: memoryStore.nextMatchId++,
      status: 'pending',
      created_at: new Date()
    }));
    memoryStore.matches.push(...fallbackMatches);
    stats.savedCandidates = matches.length;
  }

  return { matchCount: stats.savedCandidates, stats };
}

/**
 * Save matches to DB directly from job result (clusters already contain full material info).
 * Used by the async polling endpoint.
 */
async function saveMatchesToDBDirect(clusters, singletons) {
  
  let stats = {
    candidatesGenerated: clusters.length, // approximation
    savedCandidates: clusters.length,
    routingBreakdown: { auto_merge: 0, human_review: 0, unmatched: singletons.length }
  };

  // Count routing breakdown
  for (const c of clusters) {
    if (c.status === 'auto_merged') stats.routingBreakdown.auto_merge++;
    else if (c.status === 'human_review') stats.routingBreakdown.human_review++;
  }

  // TODO: [SIH SUBMISSION BLOCKER] Implement Postgres schema for Clusters.
  // The old 'matches' table expects pairs (material1_id, material2_id) and cannot store v4 clusters.
  // Currently falling back to memoryStore. This means job results WILL BE LOST on server restart.
  // A new 'clusters' table (with JSONB or a cluster_members join table) MUST be added to config/database.js 
  // before the live demo to restore the audit trail and persistence.
  console.warn("==========================================================================");
  console.warn("WARNING: Postgres storage bypassed! Results are in memoryStore ONLY.");
  console.warn("Server restarts will clear all clusters. Implement JSONB clusters table!");
  console.warn("==========================================================================");

  // Fallback to memory store since Postgres schema isn't migrated to clusters yet
  memoryStore.clusters = clusters;
  memoryStore.singletons = singletons;

  return { matchCount: clusters.length, stats };
}



module.exports = router;
