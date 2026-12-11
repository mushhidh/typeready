\set ON_ERROR_STOP on
BEGIN;
CREATE TABLE IF NOT EXISTS exam_papers (
    session_id bigint PRIMARY KEY REFERENCES study_sessions(id),
    deadline_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS exam_items (
    session_id bigint NOT NULL REFERENCES exam_papers(session_id),
    question_id bigint NOT NULL REFERENCES questions(id),
    position integer NOT NULL,
    system_name text NOT NULL,
    content jsonb NOT NULL,
    option_id bigint,
    flagged boolean NOT NULL DEFAULT false,
    PRIMARY KEY (session_id, position),
    UNIQUE (session_id, question_id),
    FOREIGN KEY (question_id, option_id) REFERENCES answer_options(question_id, id)
);
ALTER TABLE learners ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false;
ALTER TABLE learners ADD COLUMN IF NOT EXISTS recovery_hash text;
COMMIT;
