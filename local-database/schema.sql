-- LOCAL DATABASE START
-- ChakriQ local-only question content schema. This does not connect to Production D1.
CREATE DATABASE IF NOT EXISTS chakriq_local CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE chakriq_local;

CREATE TABLE IF NOT EXISTS local_bcs_questions (
  id VARCHAR(80) NOT NULL PRIMARY KEY,
  status VARCHAR(20) NOT NULL DEFAULT 'draft',
  subject_id VARCHAR(100) NOT NULL DEFAULT '',
  chapter VARCHAR(200) NOT NULL DEFAULT '',
  question_text LONGTEXT NULL,
  payload_json LONGTEXT NOT NULL,
  imported_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_local_status_subject (status, subject_id),
  INDEX idx_local_subject_chapter (subject_id, chapter)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- LOCAL DATABASE END
