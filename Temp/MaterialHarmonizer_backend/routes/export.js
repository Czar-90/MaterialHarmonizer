const express = require('express');
const router = express.Router();
const { query } = require('../config/database');

/**
 * GET /api/export-materials
 * Export all source materials
 */
router.get('/export-materials', async (req, res) => {
  try {
    const { format = 'json' } = req.query;

    const result = await query(
      `SELECT m.*, n.national_code
       FROM source_materials m
       LEFT JOIN national_catalog n ON m.national_catalog_id = n.id
       ORDER BY m.id ASC`
    );

    const materials = result.rows;

    if (format === 'csv') {
      const csvLines = [
        'ID,Serial_Number,Material_Code,Description,Sector,CPSE_Name,Specifications,UOM,Quantity,Supplier,National_Catalog_ID,National_Code'
      ];
      for (const m of materials) {
        csvLines.push([
          m.id,
          `"${m.serial_number || ''}"`,
          `"${m.material_code || ''}"`,
          `"${m.description || ''}"`,
          `"${m.sector || ''}"`,
          `"${m.cpse_name || ''}"`,
          `"${m.specifications || ''}"`,
          `"${m.uom || ''}"`,
          m.quantity || '',
          `"${m.supplier || ''}"`,
          m.national_catalog_id || '',
          `"${m.national_code || ''}"`
        ].join(','));
      }
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=materials.csv');
      return res.send(csvLines.join('\n'));
    }

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename=materials.json');
    return res.json({ success: true, count: materials.length, materials });
  } catch (error) {
    console.error('Export materials error:', error.message);
    return res.status(500).json({ success: false, error: 'Database error during export' });
  }
});

/**
 * GET /api/export-mapping
 * Export approved/pending matches as a SAP-ready JSON mapping file
 */
router.get('/export-mapping', async (req, res) => {
  try {
    const { format = 'json', status = 'all' } = req.query;

    let matches = [];

    // Map legacy 'approved' param to 'merged' human decision for compatibility
    const targetStatus = status === 'approved' ? 'merged' : status;
    
    let sql = `
      SELECT m.*,
        mat1.material_code AS material1_code, mat1.description AS material1_desc, mat1.cpse_name AS material1_cpse,
        mat2.material_code AS material2_code, mat2.description AS material2_desc, mat2.cpse_name AS material2_cpse
       FROM match_candidates m
       LEFT JOIN source_materials mat1 ON m.material1_id = mat1.id
       LEFT JOIN source_materials mat2 ON m.material2_id = mat2.id
    `;
    const params = [];
    
    if (status !== 'all') {
      sql += ' WHERE m.review_status = $1 OR m.human_decision = $1';
      params.push(targetStatus);
    }
    sql += ' ORDER BY m.match_score DESC';

    const matchResult = await query(sql, params);
    matches = matchResult.rows;

    const matResult = await query('SELECT COUNT(*) as count FROM source_materials', []);
    const totalMaterials = parseInt(matResult.rows[0].count, 10);

    const exportData = {
      metadata: {
        generated_at: new Date().toISOString(),
        system: 'MaterialHarmonizer — SIH 2026 PS26099',
        total_materials: totalMaterials,
        total_matches: matches.length,
        export_status: status,
        format_version: '1.0.0'
      },
      summary: {
        suggest_merge: matches.filter(m => m.routing_action === 'suggest_merge').length,
        human_review: matches.filter(m => m.routing_action === 'human_review').length,
        estimated_annual_savings_lakhs:
          ((matches.filter(m => m.routing_action === 'suggest_merge').length * 15000) +
           (matches.filter(m => m.routing_action === 'human_review').length * 5000)) / 100000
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
          score: parseFloat(m.match_score),
          confidence_pct: Math.round(parseFloat(m.match_score) * 100),
          reason: m.match_reason,
          layer: m.match_layer,
          recommended_action: m.routing_action
        },
        validation: {
          status: m.review_status,
          decision: m.human_decision,
          reviewer_identifier: m.reviewer_identifier,
          reviewed_at: m.reviewed_at,
          notes: m.notes
        },
        proposed_standard_code: m.proposed_national_code
      }))
    };

    if (format === 'csv') {
      const csvLines = [
        'Mapping_ID,Material1_Code,Material1_Desc,Material1_CPSE,Material2_Code,Material2_Desc,Material2_CPSE,Score,Confidence,Reason,Action,Review_Status,Human_Decision'
      ];
      for (const m of exportData.mappings) {
        csvLines.push([
          m.mapping_id,
          `"${m.source_material.code || ''}"`,
          `"${m.source_material.description || ''}"`,
          `"${m.source_material.cpse || ''}"`,
          `"${m.target_material.code || ''}"`,
          `"${m.target_material.description || ''}"`,
          `"${m.target_material.cpse || ''}"`,
          m.matching.score,
          m.matching.confidence_pct + '%',
          `"${m.matching.reason || ''}"`,
          m.matching.recommended_action,
          m.validation.status,
          m.validation.decision || ''
        ].join(','));
      }
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=material_mapping.csv');
      return res.send(csvLines.join('\n'));
    }

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename=material_mapping.json');
    return res.json(exportData);

  } catch (error) {
    console.error('Export mapping error:', error.message);
    return res.status(500).json({ success: false, error: 'Database error during export' });
  }
});

/**
 * GET /api/export-catalog
 * Export National Catalog with mapped materials
 */
router.get('/export-catalog', async (req, res) => {
  try {
    const { format = 'json' } = req.query;

    const catalogRes = await query('SELECT * FROM national_catalog ORDER BY id ASC');
    const sourceRes = await query('SELECT * FROM source_materials WHERE national_catalog_id IS NOT NULL');

    const mappedCatalogs = catalogRes.rows.map(cat => ({
      ...cat,
      source_materials: sourceRes.rows
        .filter(sm => sm.national_catalog_id === cat.id)
        .map(sm => ({
          material_code: sm.material_code,
          description: sm.description,
          cpse_name: sm.cpse_name,
          sector: sm.sector,
          specifications: sm.specifications,
          uom: sm.uom,
          quantity: sm.quantity,
          supplier: sm.supplier
        }))
    }));

    if (format === 'csv') {
      const csvLines = [
        'National_Code,Standard_Description,Standard_Specifications,Source_Material_Code,Source_Description,Source_CPSE'
      ];
      for (const cat of mappedCatalogs) {
        if (cat.source_materials.length === 0) {
          csvLines.push([
            `"${cat.national_code || ''}"`,
            `"${cat.standard_description || ''}"`,
            `"${cat.standard_specifications || ''}"`,
            '', '', ''
          ].join(','));
        } else {
          for (const sm of cat.source_materials) {
            csvLines.push([
              `"${cat.national_code || ''}"`,
              `"${cat.standard_description || ''}"`,
              `"${cat.standard_specifications || ''}"`,
              `"${sm.material_code || ''}"`,
              `"${sm.description || ''}"`,
              `"${sm.cpse_name || ''}"`
            ].join(','));
          }
        }
      }
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=national_catalog.csv');
      return res.send(csvLines.join('\n'));
    }

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename=national_catalog.json');
    return res.json({ success: true, count: mappedCatalogs.length, catalogs: mappedCatalogs });

  } catch (error) {
    console.error('Export catalog error:', error.message);
    return res.status(500).json({ success: false, error: 'Database error during export' });
  }
});

/**
 * GET /api/stats
 * Summary statistics for dashboard
 */
router.get('/stats', async (req, res) => {
  try {
    const matCount = await query('SELECT COUNT(*) as count FROM source_materials', []);
    const matchCount = await query('SELECT COUNT(*) as count, AVG(match_score) as avg FROM match_candidates', []);
    
    const statusBreakdown = await query(
      'SELECT review_status as status, COUNT(*) as count FROM match_candidates GROUP BY review_status', []
    );
    const cpseBreakdown = await query(
      'SELECT cpse_name as cpse, COUNT(*) as count FROM source_materials GROUP BY cpse_name ORDER BY count DESC', []
    );
    const layerBreakdown = await query(
      'SELECT match_layer, COUNT(*) as count FROM match_candidates GROUP BY match_layer', []
    );

    return res.json({
      success: true,
      stats: {
        total_materials: parseInt(matCount.rows[0].count, 10),
        total_matches: parseInt(matchCount.rows[0].count, 10),
        avg_confidence: parseFloat(matchCount.rows[0].avg || 0).toFixed(2),
        status_breakdown: statusBreakdown.rows,
        cpse_breakdown: cpseBreakdown.rows,
        layer_breakdown: layerBreakdown.rows
      }
    });
  } catch (error) {
    console.error('Stats error:', error.message);
    return res.status(500).json({ success: false, error: 'Database error fetching stats' });
  }
});

module.exports = router;
