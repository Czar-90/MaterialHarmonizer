const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const router = express.Router();

const { processCsvFile } = require('../utils/csvParser');
const { query } = require('../config/database');

// In-memory fallback store (when DB not available)
const memoryStore = require('../utils/memoryStore');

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
        error: 'No valid materials found in CSV. Ensure columns: Material_Code, Description, CPSE'
      });
    }

    let savedMaterials = [];

    try {
      // Try to save to DB
      await query('BEGIN', []);

      for (const mat of materials) {
        const result = await query(
          `INSERT INTO materials (original_code, cpse, description, specifications, uom, quantity, supplier, last_procured)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
          [mat.original_code, mat.cpse, mat.description, mat.specifications,
           mat.uom, mat.quantity, mat.supplier, mat.last_procured || null]
        );
        savedMaterials.push(result.rows[0]);
      }

      await query('COMMIT', []);

      // Audit log
      await query(
        `INSERT INTO audit_log (action, details) VALUES ($1, $2)`,
        ['CSV_UPLOAD', `Uploaded ${savedMaterials.length} materials from ${req.file.originalname}`]
      ).catch(() => {});

    } catch (dbError) {
      await query('ROLLBACK', []).catch(() => {});
      // Fall back to memory store
      console.warn('DB unavailable, using memory store');
      savedMaterials = materials.map((m, i) => ({ ...m, id: memoryStore.nextId++, created_at: new Date() }));
      memoryStore.materials.push(...savedMaterials);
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
    return res.status(400).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/materials
 * Retrieve uploaded materials
 */
router.get('/materials', async (req, res) => {
  try {
    const { limit = 100, cpse } = req.query;

    let result;
    try {
      if (cpse) {
        result = await query('SELECT * FROM materials WHERE cpse = $1 ORDER BY created_at DESC LIMIT $2', [cpse, limit]);
      } else {
        result = await query('SELECT * FROM materials ORDER BY created_at DESC LIMIT $1', [limit]);
      }
      return res.json({ success: true, count: result.rows.length, materials: result.rows });
    } catch (dbError) {
      const mats = cpse
        ? memoryStore.materials.filter(m => m.cpse === cpse)
        : memoryStore.materials;
      return res.json({ success: true, count: mats.length, materials: mats.slice(0, limit) });
    }

  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
