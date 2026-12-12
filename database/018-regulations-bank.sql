ALTER TABLE subjects ALTER COLUMN aircraft_id DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS subjects_regulations_name
  ON subjects (lower(name)) WHERE aircraft_id IS NULL;

CREATE OR REPLACE FUNCTION initialize_question_applicability() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO question_applicability (question_id, aircraft_id, subject_id)
    SELECT NEW.id, s.aircraft_id, s.id FROM subjects s
    WHERE s.id = NEW.subject_id AND s.aircraft_id IS NOT NULL
    ON CONFLICT DO NOTHING;
    RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS regulations_question_references (
  question_id bigint PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
  document_id bigint NOT NULL REFERENCES technical_documents(id) ON DELETE CASCADE,
  pdf_page integer NOT NULL CHECK (pdf_page > 0),
  reference_text text NOT NULL
);
ALTER TABLE questions ADD COLUMN IF NOT EXISTS regulations boolean NOT NULL DEFAULT false;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS regulation_authority text;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS regulation_concept text;
DROP INDEX IF EXISTS questions_source_qid_key;
CREATE UNIQUE INDEX questions_source_qid_key ON questions (regulations, source_bank, source_qid);
