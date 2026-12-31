-- Structure of the live D1 database "cypresswoodspickleball". No data.
-- worker.js creates these tables itself on first use, so this file is for reference.
CREATE TABLE IF NOT EXISTS store(key TEXT PRIMARY KEY, value TEXT, ver INTEGER NOT NULL DEFAULT 1, updated_at TEXT);
CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS attempts(ip TEXT, ts INTEGER);
