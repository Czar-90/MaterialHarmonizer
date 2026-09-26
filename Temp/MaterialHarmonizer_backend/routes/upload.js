const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const router = express.Router();

const { processCsvFile } = require('../utils/csvParser');
const { query } = require('../config/database');

// Multer storage config
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, 'materials-' + uniqueSuffix + '.csv');
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
  fileFilter: (req, file, cb) => {
    const allowed = ['.csv', 'text/csv', 'application/csv', 'application/vnd.ms-excel', 'text/plain'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext === '.csv' || allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV files are allowed'));
    }
  }
});

/**
 * POST /api/upload-materials
 * Upload and parse a CSV file of materials
 */
router.post('/upload-materials', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, error: 'No file uploaded' });
  }

  try {
    const materials = await processCsvFile(req.file.path);

    // Validate errors from parser
    if (materials.validationErrors && materials.validationErrors.length > 0) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({
        success: false,
        error: 'CSV validation failed',
        validationErrors: materials.validationErrors
      });
    }

    if (materials.length === 0) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({
        success: false,
        error: 'No valid materials found in CSV.'
      });
    }

    let savedMaterials = [];

    try {
      await query('BEGIN', []);

      for (const mat of materials) {
        const result = await query(
          `INSERT INTO source_materials (serial_number, material_code, description, sector, cpse_name, specifications, uom, quantity, supplier)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
          [
            mat.serial_number || null,
            mat.material_code,
            mat.description,
            mat.sector,
            mat.cpse_name,
            mat.specifications || null,
            mat.uom || null,
            mat.quantity,
            mat.supplier || null
          ]
        );
        
        const insertedMat = result.rows[0];
        savedMaterials.push(insertedMat);

        await query(
          `INSERT INTO audit_logs (action_type, source_material_id, actor, details) VALUES ($1, $2, $3, $4)`,
          ['INGESTION', insertedMat.id, 'system', JSON.stringify({ filename: req.file.originalname })]
        );
      }

      await query('COMMIT', []);
    } catch (dbError) {
      await query('ROLLBACK', []).catch(() => {});
      fs.unlink(req.file.path, () => {});
      console.error('Database insertion error:', dbError.message);
      return res.status(500).json({ success: false, error: 'Database transaction failed during ingestion.' });
    }

    // Clean up uploaded file
    fs.unlink(req.file.path, () => {});

    return res.json({
      success: true,
      count: savedMaterials.length,
      materials: savedMaterials
    });

  } catch (error) {
    console.error('Upload error:', error.message);
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(400).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/materials
 * Retrieve uploaded materials
 */
router.get('/materials', async (req, res) => {
  try {
    const { limit = 100, cpse_name } = req.query;

    if (cpse_name) {
      const result = await query('SELECT * FROM source_materials WHERE cpse_name = $1 ORDER BY created_at DESC LIMIT $2', [cpse_name, limit]);
      return res.json({ success: true, count: result.rows.length, materials: result.rows });
    } else {
      const result = await query('SELECT * FROM source_materials ORDER BY created_at DESC LIMIT $1', [limit]);
      return res.json({ success: true, count: result.rows.length, materials: result.rows });
    }
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
