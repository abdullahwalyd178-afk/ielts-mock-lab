-- Integrity columns for installs created before per-question points and proctoring.
-- Run once against the D1 database:  wrangler d1 execute ielts-mock-lab --file=migrations/0001_integrity.sql --remote
-- SQLite has no ADD COLUMN IF NOT EXISTS, so a second run fails on the duplicate
-- column and changes nothing else.
ALTER TABLE section_attempts ADD COLUMN violations INTEGER NOT NULL DEFAULT 0;
ALTER TABLE section_attempts ADD COLUMN violation_log TEXT;
