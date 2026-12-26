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
