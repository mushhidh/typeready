CREATE TABLE IF NOT EXISTS question_reports (
  id bigserial PRIMARY KEY,
  question_id bigint NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  learner_id bigint NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  reported_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by bigint REFERENCES learners(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS question_reports_open
  ON question_reports (question_id, learner_id) WHERE resolved_at IS NULL;
