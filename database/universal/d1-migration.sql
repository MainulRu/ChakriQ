-- Isolated Universal Question Database tables.
-- Deliberately does not alter legacy content_* or dashboard_* tables.
CREATE TABLE IF NOT EXISTS universal_questions (
  id TEXT PRIMARY KEY,
  identity_hash TEXT NOT NULL UNIQUE,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('draft','review','published')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_universal_questions_status ON universal_questions(status);
CREATE TABLE IF NOT EXISTS universal_import_batches (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL CHECK(scope = 'bcs-only'),
  source_files_json TEXT NOT NULL,
  total INTEGER NOT NULL,
  created_count INTEGER NOT NULL,
  merged_count INTEGER NOT NULL,
  review_count INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('completed','failed')),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS universal_review_queue (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES universal_import_batches(id),
  question_id TEXT,
  source_ref_json TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  reasons_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved','dismissed')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_universal_review_queue_status ON universal_review_queue(status, created_at);

-- Versioned write-back queue for status-only GitHub JSON synchronization.
CREATE TABLE IF NOT EXISTS universal_github_sync (
  id TEXT PRIMARY KEY,
  source_refs_json TEXT NOT NULL DEFAULT '[]',
  question_status TEXT NOT NULL CHECK(question_status IN ('draft','review','published','deleted')),
  version INTEGER NOT NULL DEFAULT 1,
  source_updated_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','synced','retry','conflict','failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  next_attempt_at TEXT NOT NULL,
  synced_sha TEXT,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_universal_github_sync_due
  ON universal_github_sync(status,next_attempt_at,updated_at);
CREATE TABLE IF NOT EXISTS universal_github_sync_state (
  id INTEGER PRIMARY KEY CHECK(id=1),
  cursor TEXT NOT NULL DEFAULT '',
  complete INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
