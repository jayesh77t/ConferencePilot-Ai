import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

let dbInstance: Database.Database | null = null;

export function getDb(customPath?: string): Database.Database {
  if (dbInstance && !customPath) {
    return dbInstance;
  }
  const dbPath = customPath ?? process.env.DATABASE_PATH ?? path.resolve(process.cwd(), 'data', 'conferencepilot.db');
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
  const db = new Database(dbPath);
  db.pragma('foreign_keys = ON');
  if (dbPath !== ':memory:') {
    db.pragma('journal_mode = WAL');
  }
  if (!customPath) {
    dbInstance = db;
  }
  return db;
}

export function resetDbForTests(db: Database.Database): void {
  dbInstance = db;
}
