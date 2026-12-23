CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  name TEXT,
  password_hash TEXT,
  is_guest INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  exam_slug TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'in_progress',
  started_at TEXT NOT NULL,
  completed_at TEXT,
  overall_band REAL,
  self_writing_band REAL,
  self_speaking_band REAL
);
CREATE TABLE IF NOT EXISTS section_attempts (
  id TEXT PRIMARY KEY,
  attempt_id TEXT NOT NULL,
  skill TEXT NOT NULL,
  started_at TEXT NOT NULL,
  deadline_at TEXT NOT NULL,
  submitted_at TEXT,
  raw INTEGER,
  total INTEGER,
  band REAL,
  auto_submitted INTEGER NOT NULL DEFAULT 0,
  violations INTEGER NOT NULL DEFAULT 0,
  violation_log TEXT,
  UNIQUE (attempt_id, skill)
);
CREATE TABLE IF NOT EXISTS answers (
  id TEXT PRIMARY KEY,
  section_attempt_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  response TEXT,
  correct INTEGER,
  -- One row per question per attempt: a retried or double-clicked submit must not
  -- write the same question twice and have it counted twice.
  UNIQUE (section_attempt_id, question_id)
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_attempts_user ON attempts(user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_sections_attempt ON section_attempts(attempt_id);
CREATE INDEX IF NOT EXISTS idx_answers_section ON answers(section_attempt_id);

-- For databases created before the integrity columns existed, run
-- migrations/0001_integrity.sql once instead. For databases created before
-- answers had its unique key, run migrations/0002_answers_unique.sql once.
