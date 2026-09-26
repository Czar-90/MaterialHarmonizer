/**
 * Simple in-memory store as fallback when PostgreSQL is not available.
 * This allows the app to demo without a database setup.
 */
const memoryStore = {
  materials: [],
  matches: [],
  clusters: [],
  singletons: [],
  auditLog: [],
  nextId: 1,
  nextMatchId: 1
};

module.exports = memoryStore;
