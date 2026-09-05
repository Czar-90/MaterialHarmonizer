const express = require('express');
const router = express.Router();
const { query } = require('../config/database');
const memoryStore = require('../utils/memoryStore');

/**
 * GET /api/export-mapping
 * Export approved/pending matches as a SAP-ready JSON mapping file
 */
router.get('/export-mapping', async (req, res) => {
  try {
    const { format = 'json', status = 'approved' } = req.query;

    let matches = [];
    let materials = [];

    try {
      const matchResult = await query(
        `SELECT m.*,
          mat1.original_code AS material1_code, mat1.description AS material1_desc, mat1.cpse AS material1_cpse,
          mat2.original_code AS material2_code, mat2.description AS material2_desc, mat2.cpse AS material2_cpse
         FROM matches m
         LEFT JOIN materials mat1 ON m.material1_id = mat1.id
         LEFT JOIN materials mat2 ON m.material2_id = mat2.id
         WHERE m.status = ANY($1)
         ORDER BY m.match_score DESC`,
        [status === 'all' ? ['pending', 'approved', 'flagged'] : [status]]
      );
      matches = matchResult.rows;

      const matResult = await query('SELECT * FROM materials ORDER BY created_at DESC', []);
      materials = matResult.rows;

    } catch (dbError) {
      matches = memoryStore.matches.filter(m =>
        status === 'all' ? true : m.status === status
      );
      materials = memoryStore.materials;
    }

    const exportData = {
      metadata: {
        generated_at: new Date().toISOString(),
        system: 'MaterialHarmonizer — SIH 2026 PS26099',
        total_materials: materials.length,
        total_matches: matches.length,
        export_status: status,
        format_version: '1.0.0'
      },
      summary: {
        auto_merge: matches.filter(m => m.match_score >= 0.90).length,
        human_review: matches.filter(m => m.match_score >= 0.75 && m.match_score < 0.90).length,
        keep_separate: matches.filter(m => m.match_score < 0.75).length,
        estimated_annual_savings_lakhs:
          ((matches.filter(m => m.match_score >= 0.90).length * 15000) +
           (matches.filter(m => m.match_score >= 0.75 && m.match_score < 0.90).length * 5000)) / 100000
      },
      mappings: matches.map(m => ({
        mapping_id: m.id,
        source_material: {
          code: m.material1_code,
          description: m.material1_desc,
          cpse: m.material1_cpse
        },
        target_material: {
          code: m.material2_code,
          description: m.material2_desc,
          cpse: m.material2_cpse
        },
        matching: {
          score: m.match_score,
          confidence_pct: Math.round(m.match_score * 100),
          reason: m.match_reason,
          layer: m.match_layer,
          recommended_action: m.match_score >= 0.90 ? 'AUTO_MERGE' :
                              m.match_score >= 0.75 ? 'HUMAN_REVIEW' : 'KEEP_SEPARATE'
        },
        validation: {
          status: m.status,
          approved_by: m.approved_by,
          approved_at: m.approved_at,
          notes: m.notes
        },
        proposed_standard_code: m.proposed_standard_code
      }))
    };

    if (format === 'csv') {
      // CSV export
      const csvLines = [
        'Mapping_ID,Material1_Code,Material1_Desc,Material1_CPSE,Material2_Code,Material2_Desc,Material2_CPSE,Score,Confidence,Reason,Action,Status'
      ];
      for (const m of exportData.mappings) {
        csvLines.push([
          m.mapping_id,
          `"${m.source_material.code}"`,
          `"${m.source_material.description || ''}"`,
          `"${m.source_material.cpse || ''}"`,
          `"${m.target_material.code}"`,
          `"${m.target_material.description || ''}"`,
          `"${m.target_material.cpse || ''}"`,
          m.matching.score,
          m.matching.confidence_pct + '%',
          `"${m.matching.reason || ''}"`,
          m.matching.recommended_action,
          m.validation.status
        ].join(','));
      }
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=material_mapping.csv');
      return res.send(csvLines.join('\n'));
    }

    // JSON export
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename=material_mapping.json');
    return res.json(exportData);

  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/stats
 * Summary statistics for dashboard
 */
router.get('/stats', async (req, res) => {
  try {
    try {
      const matCount = await query('SELECT COUNT(*) FROM materials', []);
      const matchCount = await query('SELECT COUNT(*), AVG(match_score) FROM matches', []);
      const statusBreakdown = await query(
        'SELECT status, COUNT(*) as count FROM matches GROUP BY status', []
      );
      const cpseBreakdown = await query(
        'SELECT cpse, COUNT(*) as count FROM materials GROUP BY cpse ORDER BY count DESC', []
      );
      const layerBreakdown = await query(
        'SELECT match_layer, COUNT(*) as count FROM matches GROUP BY match_layer', []
      );

      return res.json({
        success: true,
        stats: {
          total_materials: parseInt(matCount.rows[0].count),
          total_matches: parseInt(matchCount.rows[0].count),
          avg_confidence: parseFloat(matchCount.rows[0].avg || 0).toFixed(2),
          status_breakdown: statusBreakdown.rows,
          cpse_breakdown: cpseBreakdown.rows,
          layer_breakdown: layerBreakdown.rows
        }
      });
    } catch (dbError) {
      const mats = memoryStore.materials;
      const matches = memoryStore.matches;

      return res.json({
        success: true,
        stats: {
          total_materials: mats.length,
          total_matches: matches.length,
          avg_confidence: matches.length
            ? (matches.reduce((a, m) => a + (m.match_score || 0), 0) / matches.length).toFixed(2)
            : 0,
          status_breakdown: [
            { status: 'pending',  count: matches.filter(m => m.status === 'pending').length },
            { status: 'approved', count: matches.filter(m => m.status === 'approved').length },
            { status: 'rejected', count: matches.filter(m => m.status === 'rejected').length }
          ],
          cpse_breakdown: [...new Set(mats.map(m => m.cpse))].map(cpse => ({
            cpse, count: mats.filter(m => m.cpse === cpse).length
          }))
        }
      });
    }
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
