\set ON_ERROR_STOP on
BEGIN;

CREATE TABLE technical_documents (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title text NOT NULL,
    document_type text NOT NULL CHECK (document_type IN ('FCOM','QRH','AFM','FCTM','Training','Other')),
    revision text NOT NULL,
    effective_on date,
    original_filename text NOT NULL,
    page_count integer NOT NULL CHECK (page_count > 0),
    byte_length integer NOT NULL CHECK (byte_length > 0),
    sha256 text NOT NULL UNIQUE,
    learner_access boolean NOT NULL DEFAULT false,
    archived_at timestamptz,
    uploaded_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (title, document_type, revision)
);

CREATE TABLE technical_document_files (
    document_id bigint PRIMARY KEY REFERENCES technical_documents(id) ON DELETE CASCADE,
    pdf bytea NOT NULL
);

CREATE TABLE technical_document_aircraft (
    document_id bigint NOT NULL REFERENCES technical_documents(id) ON DELETE CASCADE,
    aircraft_id bigint NOT NULL REFERENCES aircraft_types(id),
    PRIMARY KEY (document_id, aircraft_id)
);
CREATE INDEX technical_document_aircraft_aircraft_idx ON technical_document_aircraft (aircraft_id);

CREATE TABLE question_document_links (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    question_id bigint NOT NULL,
    aircraft_id bigint NOT NULL,
    document_id bigint NOT NULL,
    pdf_page integer NOT NULL CHECK (pdf_page > 0),
    kind text NOT NULL CHECK (kind IN ('reference', 'figure')),
    label text NOT NULL DEFAULT '',
    reference_text text NOT NULL DEFAULT '',
    FOREIGN KEY (question_id, aircraft_id)
        REFERENCES question_applicability (question_id, aircraft_id) ON DELETE CASCADE,
    FOREIGN KEY (document_id, aircraft_id)
        REFERENCES technical_document_aircraft (document_id, aircraft_id),
    UNIQUE (question_id, aircraft_id, document_id, pdf_page, kind, reference_text)
);
CREATE INDEX question_document_links_document_idx ON question_document_links (document_id);

COMMIT;
