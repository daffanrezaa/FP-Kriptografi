-- Kuesioner IPD Anonim schema (design spec section A). Idempotent: safe to run on every start.
CREATE TABLE IF NOT EXISTS app_user (
  id            INTEGER PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE,            -- NRP for students
  name          TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('mahasiswa','panitia')),
  password_hash TEXT NOT NULL                     -- 'scrypt$<salt_hex>$<hash_hex>'
);
CREATE TABLE IF NOT EXISTS auth_session (
  id         TEXT PRIMARY KEY,                    -- 32 random bytes, base64url
  user_id    INTEGER NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL                     -- epoch ms
);
CREATE TABLE IF NOT EXISTS period (
  id    INTEGER PRIMARY KEY,
  code  TEXT NOT NULL UNIQUE,                     -- '2026-GANJIL', 'LAB'
  label TEXT NOT NULL,
  kind  TEXT NOT NULL CHECK (kind IN ('real','lab'))
);
CREATE TABLE IF NOT EXISTS lecturer (id INTEGER PRIMARY KEY, nip TEXT NOT NULL UNIQUE, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS course   (id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS offering (
  id          INTEGER PRIMARY KEY,
  period_id   INTEGER NOT NULL REFERENCES period(id),
  course_id   INTEGER NOT NULL REFERENCES course(id),
  lecturer_id INTEGER NOT NULL REFERENCES lecturer(id),
  class_code  TEXT NOT NULL,
  UNIQUE (period_id, course_id, class_code)
);
CREATE TABLE IF NOT EXISTS enrollment (
  user_id     INTEGER NOT NULL REFERENCES app_user(id),
  offering_id INTEGER NOT NULL REFERENCES offering(id),
  PRIMARY KEY (user_id, offering_id)
);
CREATE TABLE IF NOT EXISTS signing_key (          -- one key per period
  id         INTEGER PRIMARY KEY,
  period_id  INTEGER NOT NULL UNIQUE REFERENCES period(id),
  curve      TEXT NOT NULL CHECK (curve IN ('toy','p256')),
  public_hex TEXT NOT NULL,                       -- compressed SEC1
  secret_hex TEXT NOT NULL,                       -- x (demo limitation, see design spec J)
  serialize  INTEGER NOT NULL DEFAULT 1 CHECK (serialize IN (0,1)),
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS signing_session (
  id        TEXT PRIMARY KEY,                       -- 16 random bytes, base64url
  key_id    INTEGER NOT NULL REFERENCES signing_key(id),
  user_id   INTEGER REFERENCES app_user(id),        -- NULL only for the lab period
  status    TEXT NOT NULL CHECK (status IN ('open','signed','expired')),
  r_hex     TEXT NOT NULL,
  k_hex     TEXT,                                   -- erased on sign/expire
  c_hex     TEXT,
  s_hex     TEXT,
  opened_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  signed_at INTEGER,
  CHECK ((status = 'open') = (k_hex IS NOT NULL)),
  CHECK ((status = 'signed') = (s_hex IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS signing_session_key_status ON signing_session(key_id, status);
CREATE TABLE IF NOT EXISTS issuance (             -- quota: 1 token per (NRP, period)
  user_id    INTEGER NOT NULL REFERENCES app_user(id),
  period_id  INTEGER NOT NULL REFERENCES period(id),
  session_id TEXT NOT NULL UNIQUE REFERENCES signing_session(id),
  status     TEXT NOT NULL CHECK (status IN ('pending','issued')),
  PRIMARY KEY (user_id, period_id)
);
CREATE TABLE IF NOT EXISTS nullifier (
  period_id INTEGER NOT NULL REFERENCES period(id),
  value     TEXT NOT NULL,                          -- hex, 32 bytes
  spent_on  TEXT NOT NULL,                          -- 'YYYY-MM-DD' (rounded to the day)
  PRIMARY KEY (period_id, value)
);
CREATE TABLE IF NOT EXISTS evaluation (           -- NO user_id, IP or precise timestamp
  id          TEXT PRIMARY KEY,                   -- 16 random bytes (not autoincrement: order leaks)
  period_id   INTEGER NOT NULL REFERENCES period(id),
  nullifier   TEXT NOT NULL,
  token_b64   TEXT NOT NULL,                      -- kept so anyone can re-audit it
  received_on TEXT NOT NULL,
  FOREIGN KEY (period_id, nullifier) REFERENCES nullifier(period_id, value)
);
CREATE TABLE IF NOT EXISTS evaluation_item (
  evaluation_id TEXT NOT NULL REFERENCES evaluation(id) ON DELETE CASCADE,
  offering_id   INTEGER NOT NULL REFERENCES offering(id),
  q1 INTEGER NOT NULL CHECK (q1 BETWEEN 1 AND 5), q2 INTEGER NOT NULL CHECK (q2 BETWEEN 1 AND 5),
  q3 INTEGER NOT NULL CHECK (q3 BETWEEN 1 AND 5), q4 INTEGER NOT NULL CHECK (q4 BETWEEN 1 AND 5),
  q5 INTEGER NOT NULL CHECK (q5 BETWEEN 1 AND 5),
  comment TEXT CHECK (comment IS NULL OR length(comment) <= 500),
  PRIMARY KEY (evaluation_id, offering_id)
);
