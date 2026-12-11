\set ON_ERROR_STOP on
BEGIN;

ALTER TABLE study_sessions
    ADD COLUMN IF NOT EXISTS subject_id bigint REFERENCES subjects(id),
    ADD COLUMN IF NOT EXISTS question_ids bigint[] NOT NULL DEFAULT '{}';

COMMIT;
