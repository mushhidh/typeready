BEGIN;

ALTER TABLE study_sessions ADD COLUMN IF NOT EXISTS shuffle_answers boolean NOT NULL DEFAULT false;
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS confidence text CHECK (confidence IN ('guessing', 'unsure', 'confident'));
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS response_ms integer CHECK (response_ms BETWEEN 0 AND 900000);
ALTER TABLE exam_papers ALTER COLUMN deadline_at DROP NOT NULL;
ALTER TABLE exam_papers ADD COLUMN IF NOT EXISTS passing_score smallint CHECK (passing_score IN (70,75,80,90));

CREATE TABLE IF NOT EXISTS question_personal (
  learner_id bigint NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  question_id bigint NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  bookmarked boolean NOT NULL DEFAULT false,
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 2000),
  PRIMARY KEY (learner_id, question_id)
);

COMMIT;
