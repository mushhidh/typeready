BEGIN;

CREATE TABLE IF NOT EXISTS flashcard_reviews (
  learner_id bigint NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  question_id bigint NOT NULL,
  aircraft_id bigint NOT NULL,
  confidence smallint CHECK (confidence BETWEEN 1 AND 3),
  due_at timestamptz NOT NULL DEFAULT now(),
  bookmarked boolean NOT NULL DEFAULT false,
  PRIMARY KEY (learner_id, question_id, aircraft_id),
  FOREIGN KEY (question_id, aircraft_id)
    REFERENCES question_applicability(question_id, aircraft_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS study_goals (
  learner_id bigint NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  aircraft_id bigint NOT NULL REFERENCES aircraft_types(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('Type rating', 'Recurrent training', 'Examination', 'Interview')),
  target_on date NOT NULL,
  daily_target smallint NOT NULL CHECK (daily_target BETWEEN 1 AND 100),
  PRIMARY KEY (learner_id, aircraft_id)
);

COMMIT;
