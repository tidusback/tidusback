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
      clean_title INTEGER DEFAULT 0,
      updated_taxes INTEGER DEFAULT 0,
      no_boundary_issues INTEGER DEFAULT 0,
      no_occupants INTEGER DEFAULT 0,
      right_of_way INTEGER DEFAULT 0,
      safe_flood_score INTEGER DEFAULT 0,
      title_number TEXT,
      title_verified_date TEXT,
      tax_declaration_number TEXT,
      tax_updated_year INTEGER,
      encumbrances TEXT,
      zoning TEXT,
      annotations TEXT,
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
  `);
}

function runMigrations(db) {
  const migrations = [
    `ALTER TABLE properties ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE`,
    `ALTER TABLE documents ADD COLUMN original_name TEXT`,
    `ALTER TABLE documents ADD COLUMN file_size INTEGER`,
    `ALTER TABLE documents ADD COLUMN mime_type TEXT`,
  ];
  for (const sql of migrations) {
    try { db.exec(sql); } catch (_) {}
  }
}

module.exports = { getDb };
