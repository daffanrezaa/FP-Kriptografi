import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

type Db = Database.Database;
// Kept on globalThis so Next dev (separate route bundles, HMR) shares one connection.
const g = globalThis as unknown as { __edomDb?: Db };

function init(db: Db): Db {
  db.pragma('foreign_keys = ON');
  db.exec(fs.readFileSync(path.join(process.cwd(), 'src/server/schema.sql'), 'utf8'));
  return db;
}

/** Singleton connection. DB_PATH defaults to ./data/edom.db. */
export function getDb(): Db {
  if (!g.__edomDb) {
    const file = process.env.DB_PATH ?? path.join(process.cwd(), 'data', 'edom.db');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const db = new Database(file);
    db.pragma('journal_mode = WAL');
    g.__edomDb = init(db);
  }
  return g.__edomDb;
}

/** Fresh in-memory database installed as the singleton (tests). */
export function openTestDb(): Db {
  g.__edomDb?.close();
  g.__edomDb = init(new Database(':memory:'));
  return g.__edomDb;
}
