-- Databases created before answers had its unique key: keep the newest row for each
-- question of an attempt, then enforce one row per question. Run once against an
-- existing database:
--   wrangler d1 execute ielts_mock_lab --remote --file=./migrations/0002_answers_unique.sql
-- Take a backup first: the DELETE below removes rows.

DELETE FROM answers
 WHERE rowid NOT IN (
   SELECT max(rowid) FROM answers GROUP BY section_attempt_id, question_id
 );

CREATE UNIQUE INDEX IF NOT EXISTS idx_answers_unique
  ON answers (section_attempt_id, question_id);
