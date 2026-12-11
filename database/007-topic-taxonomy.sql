\set ON_ERROR_STOP on
BEGIN;

CREATE TABLE IF NOT EXISTS subject_subtopics (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    subject_id bigint NOT NULL REFERENCES subjects(id),
    name text NOT NULL,
    UNIQUE (subject_id, name),
    UNIQUE (subject_id, id)
);
CREATE TABLE IF NOT EXISTS knowledge_concepts (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    subtopic_id bigint NOT NULL REFERENCES subject_subtopics(id),
    name text NOT NULL,
    UNIQUE (subtopic_id, name),
    UNIQUE (subtopic_id, id)
);

ALTER TABLE question_applicability
    ADD COLUMN subtopic_id bigint,
    ADD COLUMN concept_id bigint,
    ADD CONSTRAINT question_applicability_subtopic_fk FOREIGN KEY (subject_id, subtopic_id)
        REFERENCES subject_subtopics (subject_id, id),
    ADD CONSTRAINT question_applicability_concept_fk FOREIGN KEY (subtopic_id, concept_id)
        REFERENCES knowledge_concepts (subtopic_id, id),
    ADD CONSTRAINT question_applicability_concept_requires_subtopic
        CHECK (concept_id IS NULL OR subtopic_id IS NOT NULL);

CREATE INDEX question_applicability_subtopic_idx ON question_applicability (subtopic_id);
CREATE INDEX question_applicability_concept_idx ON question_applicability (concept_id);

ALTER TABLE study_sessions ADD COLUMN study_focus text;

COMMIT;
