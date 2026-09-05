const express = require('express');
const router = express.Router();
const { query } = require('../config/database');
const memoryStore = require('../utils/memoryStore');

/**
 * POST /api/validate-match
 * Human approval workflow: approve / reject / flag a match
 */
router.post('/validate-match', async (req, res) => {
  const { matchId, action, notes, approvedBy = 'reviewer' } = req.body;

  if (!matchId || !action) {
    return res.status(400).json({ success: false, error: 'matchId and action are required' });
  }

  const validActions = ['approve', 'reject', 'flag'];
  if (!validActions.includes(action)) {
    return res.status(400).json({ success: false, error: `action must be one of: ${validActions.join(', ')}` });
  }

  const statusMap = {
    approve: 'approved',
    reject: 'rejected',
    flag: 'flagged'
  };

  try {
    try {
      const result = await query(
        `UPDATE matches
         SET status = $1, approved_by = $2, approved_at = NOW(), notes = $3
         WHERE id = $4
         RETURNING *`,
        [statusMap[action], approvedBy, notes || null, matchId]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ success: false, error: 'Match not found' });
      }

      // Audit log
      await query(
        `INSERT INTO audit_log (action, match_id, changed_by, details)
         VALUES ($1, $2, $3, $4)`,
        [`MATCH_${action.toUpperCase()}`, matchId, approvedBy, notes || '']
      ).catch(() => {});

      return res.json({ success: true, message: `Match ${action}d successfully`, match: result.rows[0] });

    } catch (dbError) {
      // Memory fallback
      const match = memoryStore.matches.find(m => m.id == matchId);
      if (!match) return res.status(404).json({ success: false, error: 'Match not found' });

      match.status = statusMap[action];
      match.approved_by = approvedBy;
      match.approved_at = new Date();
      match.notes = notes;

      return res.json({ success: true, message: `Match ${action}d successfully`, match });
    }

  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/audit-log
 * Return recent audit trail entries
 */
router.get('/audit-log', async (req, res) => {
  try {
    const { limit = 50 } = req.query;
    try {
      const result = await query(
        'SELECT * FROM audit_log ORDER BY timestamp DESC LIMIT $1', [limit]
      );
      return res.json({ success: true, logs: result.rows });
    } catch (dbError) {
      return res.json({ success: true, logs: memoryStore.auditLog.slice(-limit) });
    }
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
