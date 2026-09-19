const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/material_master',
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

const SCHEMA_SQL = `
-- Materials table
CREATE TABLE IF NOT EXISTS materials (
  id SERIAL PRIMARY KEY,
  original_code VARCHAR(100) NOT NULL,
  cpse VARCHAR(100),
  description TEXT,
  specifications TEXT,
  uom VARCHAR(50),
  quantity NUMERIC,
  supplier VARCHAR(200),
  last_procured DATE,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Matches table
CREATE TABLE IF NOT EXISTS matches (
  id SERIAL PRIMARY KEY,
  material1_id INT REFERENCES materials(id),
  material2_id INT REFERENCES materials(id),
  match_score NUMERIC(4,3),
  match_reason VARCHAR(500),
  match_layer VARCHAR(50),
  status VARCHAR(50) DEFAULT 'pending',
  proposed_standard_code VARCHAR(100),
  approved_by VARCHAR(100),
  approved_at TIMESTAMP,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(material1_id, material2_id),
  CHECK(material1_id < material2_id)
);

-- Audit log
CREATE TABLE IF NOT EXISTS audit_log (
  id SERIAL PRIMARY KEY,
  action VARCHAR(200),
  material_id INT REFERENCES materials(id),
  match_id INT REFERENCES matches(id),
  changed_by VARCHAR(100) DEFAULT 'system',
  details TEXT,
  timestamp TIMESTAMP DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_matches_status ON matches(status);
CREATE INDEX IF NOT EXISTS idx_matches_score ON matches(match_score DESC);
CREATE INDEX IF NOT EXISTS idx_materials_cpse ON materials(cpse);
CREATE INDEX IF NOT EXISTS idx_materials_code ON materials(original_code);
`;

async function initializeDatabase() {
  try {
    const client = await pool.connect();
    await client.query(SCHEMA_SQL);
    client.release();
    console.log('✅ Database schema initialized');
  } catch (error) {
    console.warn('⚠️  Database not available, running in memory mode:', error.message);
  }
}

async function query(text, params) {
  try {
    const result = await pool.query(text, params);
    return result;
  } catch (error) {
    throw error;
  }
}

module.exports = { pool, query, initializeDatabase };
