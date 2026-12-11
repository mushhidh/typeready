ALTER TABLE learners ADD COLUMN IF NOT EXISTS is_suspended boolean NOT NULL DEFAULT false;
