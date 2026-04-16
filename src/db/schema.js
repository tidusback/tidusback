const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, '../../data/ph_house_flip.db');

let db;

function getDb() {
  if (!db) {
    const fs = require('fs');
    const dataDir = path.dirname(DB_PATH);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema(db);
    runMigrations(db);
  }
  return db;
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS properties (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      province TEXT,
      property_type TEXT NOT NULL DEFAULT 'house_and_lot',
      status TEXT NOT NULL DEFAULT 'prospecting',
      source TEXT,
      asking_price REAL,
      purchase_price REAL,
      purchase_date TEXT,
      arv REAL,
      target_selling_price REAL,
      actual_selling_price REAL,
      selling_date TEXT,
      lot_area REAL,
      floor_area REAL,
      bedrooms INTEGER,
      bathrooms INTEGER,
      notes TEXT,
      flood_zone TEXT DEFAULT 'safe',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS due_diligence (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      -- Title & Legal
      clean_title INTEGER DEFAULT 0,
      updated_taxes INTEGER DEFAULT 0,
      no_boundary_issues INTEGER DEFAULT 0,
      no_occupants INTEGER DEFAULT 0,
      right_of_way INTEGER DEFAULT 0,
      safe_flood_score INTEGER DEFAULT 0,
      -- New PH-specific checks
      seller_verified INTEGER DEFAULT 0,
      no_court_cases INTEGER DEFAULT 0,
      no_undisclosed_liens INTEGER DEFAULT 0,
      dar_clearance INTEGER DEFAULT 0,
      building_permit_ok INTEGER DEFAULT 0,
      physical_inspection INTEGER DEFAULT 0,
      -- Title details
      title_number TEXT,
      title_type TEXT,
      title_verified_date TEXT,
      tax_declaration_number TEXT,
      tax_updated_year INTEGER,
      encumbrances TEXT,
      zoning TEXT,
      annotations TEXT,
      -- Inspection notes
      inspection_notes TEXT,
      structural_condition TEXT,
      electrical_condition TEXT,
      plumbing_condition TEXT,
      roof_condition TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS renovation_projects (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT,
      status TEXT NOT NULL DEFAULT 'planned',
      start_date TEXT,
      end_date TEXT,
      actual_end_date TEXT,
      total_budget REAL DEFAULT 0,
      total_spent REAL DEFAULT 0,
      contractor_name TEXT,
      contractor_contact TEXT,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS renovation_items (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES renovation_projects(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      quantity REAL DEFAULT 1,
      unit TEXT DEFAULT 'pc',
      unit_cost REAL DEFAULT 0,
      estimated_cost REAL DEFAULT 0,
      actual_cost REAL DEFAULT 0,
      status TEXT DEFAULT 'pending',
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      amount REAL NOT NULL,
      date TEXT NOT NULL,
      receipt_ref TEXT,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      doc_type TEXT NOT NULL,
      description TEXT,
      file_name TEXT,
      original_name TEXT,
      url TEXT,
      file_size INTEGER,
      mime_type TEXT,
      notes TEXT,
      uploaded_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS comps (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      address TEXT NOT NULL,
      city TEXT,
      sale_price REAL NOT NULL,
      lot_area REAL,
      floor_area REAL,
      bedrooms INTEGER,
      property_type TEXT,
      condition TEXT,
      sale_date TEXT,
      distance_km REAL,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS milestones (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      target_date TEXT,
      actual_date TEXT,
      status TEXT DEFAULT 'pending',
      notes TEXT,
      sort_order INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS marketing_listings (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      channel TEXT NOT NULL DEFAULT 'general',
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);
}

function runMigrations(db) {
  const migrations = [
    // Original migrations
    `ALTER TABLE properties ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE`,
    `ALTER TABLE documents ADD COLUMN original_name TEXT`,
    `ALTER TABLE documents ADD COLUMN file_size INTEGER`,
    `ALTER TABLE documents ADD COLUMN mime_type TEXT`,
    // New DD fields
    `ALTER TABLE due_diligence ADD COLUMN seller_verified INTEGER DEFAULT 0`,
    `ALTER TABLE due_diligence ADD COLUMN no_court_cases INTEGER DEFAULT 0`,
    `ALTER TABLE due_diligence ADD COLUMN no_undisclosed_liens INTEGER DEFAULT 0`,
    `ALTER TABLE due_diligence ADD COLUMN dar_clearance INTEGER DEFAULT 0`,
    `ALTER TABLE due_diligence ADD COLUMN building_permit_ok INTEGER DEFAULT 0`,
    `ALTER TABLE due_diligence ADD COLUMN physical_inspection INTEGER DEFAULT 0`,
    `ALTER TABLE due_diligence ADD COLUMN title_type TEXT`,
    `ALTER TABLE due_diligence ADD COLUMN inspection_notes TEXT`,
    `ALTER TABLE due_diligence ADD COLUMN structural_condition TEXT`,
    `ALTER TABLE due_diligence ADD COLUMN electrical_condition TEXT`,
    `ALTER TABLE due_diligence ADD COLUMN plumbing_condition TEXT`,
    `ALTER TABLE due_diligence ADD COLUMN roof_condition TEXT`,
  ];
  for (const sql of migrations) {
    try { db.exec(sql); } catch (_) {}
  }
}

module.exports = { getDb };
