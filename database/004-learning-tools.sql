\set ON_ERROR_STOP on
BEGIN;

ALTER TABLE learners ADD COLUMN IF NOT EXISTS password_hash text;

CREATE TABLE IF NOT EXISTS learner_logins (
    token_hash text PRIMARY KEY,
    learner_id bigint NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS learner_logins_learner_id ON learner_logins (learner_id);

CREATE TABLE IF NOT EXISTS question_versions (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    question_id bigint NOT NULL REFERENCES questions(id),
    content jsonb NOT NULL,
    status text NOT NULL CHECK (status IN ('draft', 'published')),
    created_at timestamptz NOT NULL DEFAULT now(),
    published_at timestamptz
);
CREATE INDEX IF NOT EXISTS question_versions_question_id ON question_versions (question_id, id);

ALTER TABLE attempts ADD COLUMN IF NOT EXISTS feedback_snapshot jsonb;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS content_version integer NOT NULL DEFAULT 0;
ALTER TABLE study_sessions ADD COLUMN IF NOT EXISTS revision_kind text;

COMMIT;
