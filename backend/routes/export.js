const express = require('express');
const router = express.Router();
const memoryStore = require('../utils/memoryStore');

/**
 * GET /api/export-mapping
 * Export cluster-based results as a JSON or CSV mapping file
 */
router.get('/export-mapping', async (req, res) => {
  try {
    const { format = 'json' } = req.query;

    const clusters = memoryStore.clusters || [];
    const singletons = memoryStore.singletons || [];

    const exportData = {
      metadata: {
        generated_at: new Date().toISOString(),
        system: 'MaterialHarmonizer — SIH 2026',
        total_clusters: clusters.length,
        total_singletons: singletons.length,
        format_version: '2.0.0 (Clusters)'
      },
      summary: {
        auto_merged_clusters: clusters.filter(c => c.status === 'auto_merged').length,
        human_review_clusters: clusters.filter(c => c.status === 'human_review').length,
        approved_clusters: clusters.filter(c => c.status === 'approved').length,
        unmatched_items: singletons.length
      },
      clusters,
      singletons
    };

    if (format === 'csv') {
      const csvLines = [
        'Cluster_ID,Recommended_NMC,Member_Count,Material_Code,Material_Desc,CPSE,Min_Internal_Score,Status,Ejection_Reason'
      ];
      
      // Export clusters
      for (const c of clusters) {
        for (const m of c.members) {
          csvLines.push([
            c.cluster_id,
            c.recommended_nmc,
            c.member_count,
            `"${m.code}"`,
            `"${m.desc ? m.desc.replace(/"/g, '""') : ''}"`,
            `"${m.cpse || ''}"`,
            c.min_internal_score,
            c.status,
            '' // No ejection reason for active members
          ].join(','));
        }
      }
      
      // Export singletons
      for (const s of singletons) {
        csvLines.push([
          'NONE',
          '',
          1,
          `"${s.code}"`,
          `"${s.desc ? s.desc.replace(/"/g, '""') : ''}"`,
          `"${s.cpse || ''}"`,
          '',
          s.status || 'unmatched',
          `"${s.ejection_reason ? s.ejection_reason.replace(/"/g, '""') : ''}"`
        ].join(','));
      }

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=material_clusters.csv');
      return res.send(csvLines.join('\n'));
    }

    // JSON export
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename=material_clusters.json');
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
    const clusters = memoryStore.clusters || [];
    const singletons = memoryStore.singletons || [];
    
    // Compute total materials (all members + all singletons)
    let totalMaterials = singletons.length;
    for (const c of clusters) totalMaterials += c.members.length;

    return res.json({
      success: true,
      stats: {
        total_materials: totalMaterials,
        total_clusters: clusters.length,
        total_singletons: singletons.length,
        status_breakdown: [
          { status: 'auto_merged', count: clusters.filter(c => c.status === 'auto_merged').length },
          { status: 'human_review', count: clusters.filter(c => c.status === 'human_review').length },
          { status: 'approved', count: clusters.filter(c => c.status === 'approved').length }
        ]
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
