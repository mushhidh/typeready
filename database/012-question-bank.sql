BEGIN;
ALTER TABLE questions DROP CONSTRAINT IF EXISTS questions_status_check;
ALTER TABLE questions ADD CONSTRAINT questions_status_check CHECK (status IN ('draft','in_review','published','retired'));
ALTER TABLE question_versions DROP CONSTRAINT IF EXISTS question_versions_status_check;
ALTER TABLE question_versions ADD CONSTRAINT question_versions_status_check CHECK (status IN ('draft','in_review','published'));
ALTER TABLE questions ADD COLUMN IF NOT EXISTS question_type text NOT NULL DEFAULT 'single'
  CHECK (question_type IN ('single','multiple','true_false','image'));
ALTER TABLE questions ADD COLUMN IF NOT EXISTS knowledge_version integer NOT NULL DEFAULT 0;
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS knowledge_version integer NOT NULL DEFAULT 0;
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS selected_options bigint[] NOT NULL DEFAULT '{}';
ALTER TABLE exam_items ADD COLUMN IF NOT EXISTS selected_options bigint[] NOT NULL DEFAULT '{}';
CREATE TABLE IF NOT EXISTS question_images (
 question_id bigint PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
 content_type text NOT NULL CHECK (content_type IN ('image/png','image/jpeg','image/webp')),
 bytes bytea NOT NULL CHECK (octet_length(bytes) BETWEEN 1 AND 524288)
);
COMMIT;
