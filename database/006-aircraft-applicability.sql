\set ON_ERROR_STOP on
BEGIN;

CREATE TABLE IF NOT EXISTS aircraft_manufacturers (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS aircraft_families (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    manufacturer_id bigint NOT NULL REFERENCES aircraft_manufacturers(id),
    name text NOT NULL,
    UNIQUE (manufacturer_id, name)
);
ALTER TABLE aircraft_types ADD COLUMN IF NOT EXISTS family_id bigint REFERENCES aircraft_families(id);

INSERT INTO aircraft_manufacturers (name) VALUES ('ATR') ON CONFLICT DO NOTHING;
INSERT INTO aircraft_families (manufacturer_id, name)
SELECT id, 'ATR 42/72' FROM aircraft_manufacturers WHERE name = 'ATR' ON CONFLICT DO NOTHING;
INSERT INTO aircraft_types (code, name, family_id)
SELECT v.code, v.name, f.id
FROM (VALUES ('ATR42-500','ATR 42-500'), ('ATR42-600','ATR 42-600'),
             ('ATR72-500','ATR 72-500'), ('ATR72-600','ATR 72-600')) AS v(code, name)
JOIN aircraft_families f ON f.name = 'ATR 42/72'
JOIN aircraft_manufacturers m ON m.id = f.manufacturer_id AND m.name = 'ATR'
ON CONFLICT (code) DO UPDATE SET family_id = coalesce(aircraft_types.family_id, EXCLUDED.family_id);

CREATE UNIQUE INDEX IF NOT EXISTS subjects_aircraft_and_id_key ON subjects (aircraft_id, id);
CREATE TABLE IF NOT EXISTS question_applicability (
    question_id bigint NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    aircraft_id bigint NOT NULL,
    subject_id bigint NOT NULL,
    PRIMARY KEY (question_id, aircraft_id),
    FOREIGN KEY (aircraft_id, subject_id) REFERENCES subjects (aircraft_id, id)
);
CREATE INDEX IF NOT EXISTS question_applicability_system_idx ON question_applicability (aircraft_id, subject_id);
INSERT INTO question_applicability (question_id, aircraft_id, subject_id)
SELECT q.id, s.aircraft_id, s.id FROM questions q JOIN subjects s ON s.id = q.subject_id
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION initialize_question_applicability() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO question_applicability (question_id, aircraft_id, subject_id)
    SELECT NEW.id, s.aircraft_id, s.id FROM subjects s WHERE s.id = NEW.subject_id
    ON CONFLICT DO NOTHING;
    RETURN NEW;
END;
$$;
CREATE OR REPLACE TRIGGER questions_initial_applicability
AFTER INSERT ON questions FOR EACH ROW EXECUTE FUNCTION initialize_question_applicability();

ALTER TABLE study_sessions ADD COLUMN IF NOT EXISTS aircraft_id bigint REFERENCES aircraft_types(id);
UPDATE study_sessions ss SET aircraft_id = s.aircraft_id
FROM subjects s WHERE ss.subject_id = s.id AND ss.aircraft_id IS NULL;
UPDATE study_sessions ss SET aircraft_id = a.id
FROM aircraft_types a WHERE ss.mode = 'exam' AND ss.aircraft_id IS NULL AND a.code = 'ATR72-600';
CREATE INDEX IF NOT EXISTS study_sessions_aircraft_learner_idx ON study_sessions (learner_id, aircraft_id);

COMMIT;
