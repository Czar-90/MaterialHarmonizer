require('dotenv').config({ path: __dirname + '/../.env' });
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'material_harmonizer',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

const SCHEMA_SQL = `
-- National Catalog
CREATE TABLE IF NOT EXISTS national_catalog (
  id SERIAL PRIMARY KEY,
  national_code VARCHAR(100) UNIQUE NOT NULL,
  standard_description TEXT NOT NULL,
  standard_specifications TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Source Materials
CREATE TABLE IF NOT EXISTS source_materials (
  id SERIAL PRIMARY KEY,
  serial_number VARCHAR(100),
  material_code VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  sector VARCHAR(100) NOT NULL,
  cpse_name VARCHAR(100) NOT NULL,
  specifications TEXT,
  uom VARCHAR(50),
  quantity NUMERIC,
  supplier VARCHAR(200),
  national_catalog_id INT REFERENCES national_catalog(id),
  created_at TIMESTAMP DEFAULT NOW()
);

-- Match Candidates
CREATE TABLE IF NOT EXISTS match_candidates (
  id SERIAL PRIMARY KEY,
  material1_id INT REFERENCES source_materials(id) NOT NULL,
  material2_id INT REFERENCES source_materials(id) NOT NULL,
  match_score NUMERIC(4,3) NOT NULL,
  match_layer VARCHAR(50) NOT NULL,
  match_reason TEXT,
  routing_action VARCHAR(50) NOT NULL,
  review_status VARCHAR(50) NOT NULL DEFAULT 'pending',
  human_decision VARCHAR(50),
  proposed_national_code VARCHAR(100),
  reviewer_identifier VARCHAR(100),
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  reviewed_at TIMESTAMP,
  UNIQUE(material1_id, material2_id),
  CHECK(material1_id < material2_id),
  CHECK(match_score >= 0 AND match_score <= 1),
  CHECK(routing_action IN ('suggest_merge', 'human_review')),
  CHECK(review_status IN ('pending', 'completed')),
  CHECK(human_decision IN ('merged', 'separated') OR human_decision IS NULL)
);

-- Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  action_type VARCHAR(100) NOT NULL,
  source_material_id INT REFERENCES source_materials(id),
  match_candidate_id INT REFERENCES match_candidates(id),
  national_catalog_id INT REFERENCES national_catalog(id),
  actor VARCHAR(100) NOT NULL DEFAULT 'system',
  details JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_source_materials_national_id ON source_materials(national_catalog_id);
CREATE INDEX IF NOT EXISTS idx_source_materials_sector_cpse ON source_materials(sector, cpse_name);
CREATE INDEX IF NOT EXISTS idx_match_candidates_status ON match_candidates(review_status);
CREATE INDEX IF NOT EXISTS idx_match_candidates_routing ON match_candidates(routing_action);
CREATE INDEX IF NOT EXISTS idx_match_candidates_mat1 ON match_candidates(material1_id);
CREATE INDEX IF NOT EXISTS idx_match_candidates_mat2 ON match_candidates(material2_id);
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
