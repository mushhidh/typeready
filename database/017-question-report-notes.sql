ALTER TABLE question_reports ADD COLUMN IF NOT EXISTS note text NOT NULL DEFAULT ''
  CHECK (char_length(note) <= 1000);
