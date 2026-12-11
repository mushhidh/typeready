\set ON_ERROR_STOP on
BEGIN;
CREATE TABLE IF NOT EXISTS aircraft_types (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 code text UNIQUE NOT NULL, name text NOT NULL
);
CREATE TABLE IF NOT EXISTS subjects (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 aircraft_id bigint NOT NULL REFERENCES aircraft_types(id),
 name text NOT NULL, UNIQUE(aircraft_id,name)
);
CREATE TABLE IF NOT EXISTS questions (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 subject_id bigint NOT NULL REFERENCES subjects(id),
 prompt text NOT NULL, explanation text,
 source_reference text, difficulty smallint CHECK(difficulty BETWEEN 1 AND 5),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','retired'))
);
CREATE TABLE IF NOT EXISTS answer_options (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 question_id bigint NOT NULL REFERENCES questions(id),
 answer_text text NOT NULL, is_correct boolean NOT NULL DEFAULT false,
 UNIQUE(question_id,id)
);
CREATE TABLE IF NOT EXISTS learners (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 email text UNIQUE NOT NULL, display_name text NOT NULL
);
CREATE TABLE IF NOT EXISTS study_sessions (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 learner_id bigint NOT NULL REFERENCES learners(id),
 mode text NOT NULL CHECK(mode IN ('study','exam','revision')),
 started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz
);
CREATE TABLE IF NOT EXISTS attempts (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 session_id bigint NOT NULL REFERENCES study_sessions(id),
 question_id bigint NOT NULL REFERENCES questions(id),
 option_id bigint,
 is_correct boolean NOT NULL, answered_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(question_id,option_id) REFERENCES answer_options(question_id,id)
);
CREATE TABLE IF NOT EXISTS revision_state (
 learner_id bigint NOT NULL REFERENCES learners(id),
 question_id bigint NOT NULL REFERENCES questions(id),
 mastery numeric(5,4) NOT NULL DEFAULT 0 CHECK(mastery BETWEEN 0 AND 1),
 due_at timestamptz NOT NULL DEFAULT now(),
 correct_streak integer NOT NULL DEFAULT 0 CHECK(correct_streak>=0),
 PRIMARY KEY(learner_id,question_id)
);
CREATE INDEX IF NOT EXISTS revision_due ON revision_state(learner_id,due_at);
CREATE INDEX IF NOT EXISTS attempts_session ON attempts(session_id);
INSERT INTO aircraft_types(code,name) VALUES ('ATR72-600','ATR 72-600') ON CONFLICT DO NOTHING;
COMMIT;
