\set ON_ERROR_STOP on
BEGIN;

ALTER TABLE questions
    ADD COLUMN IF NOT EXISTS source_bank text,
    ADD COLUMN IF NOT EXISTS source_qid text,
    ADD COLUMN IF NOT EXISTS source_trusted boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS subtopic text;

CREATE UNIQUE INDEX IF NOT EXISTS questions_source_qid_key
    ON questions (source_bank, source_qid);

COMMIT;
