BEGIN;
ALTER TABLE revision_state ADD COLUMN IF NOT EXISTS last_advance_at timestamptz;
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS is_retry boolean NOT NULL DEFAULT false;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS revision_importance smallint NOT NULL DEFAULT 3 CHECK (revision_importance BETWEEN 1 AND 5);
ALTER TABLE exam_items ADD COLUMN IF NOT EXISTS confidence text CHECK (confidence IN ('guessing','unsure','confident'));
ALTER TABLE exam_items ADD COLUMN IF NOT EXISTS response_ms integer CHECK (response_ms BETWEEN 0 AND 900000);
CREATE TABLE IF NOT EXISTS revision_preferences (
  learner_id bigint NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  aircraft_id bigint NOT NULL REFERENCES aircraft_types(id) ON DELETE CASCADE,
  question_limit smallint NOT NULL CHECK (question_limit IN (10,20,30,40)),
  include_new boolean NOT NULL DEFAULT true,
  PRIMARY KEY (learner_id, aircraft_id)
);
COMMIT;
