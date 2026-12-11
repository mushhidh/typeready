\set ON_ERROR_STOP on
BEGIN;

CREATE TEMP TABLE fcom79_pages (
    qid text PRIMARY KEY,
    pdf_page integer NOT NULL,
    kind text NOT NULL,
    label text NOT NULL
) ON COMMIT DROP;

INSERT INTO fcom79_pages VALUES
    ('392566', 1651, 'reference', 'Normal in-flight DC supply'),
    ('175017', 1651, 'reference', 'Normal in-flight DC supply'),
    ('309321', 1650, 'reference', 'DC service bus'),
    ('546654', 1650, 'reference', 'DC service bus'),
    ('907859', 1650, 'reference', 'Ground handling bus'),
    ('712916', 1650, 'reference', 'Ground handling bus'),
    ('757207', 1650, 'reference', 'DC utility bus load protection'),
    ('886617', 1650, 'reference', 'DC service bus'),
    ('939648', 1650, 'reference', 'DC service bus and external power'),
    ('205959', 1651, 'reference', 'Normal in-flight DC supply'),
    ('487810', 1463, 'figure', 'Antenna location drawing'),
    ('570365', 1463, 'figure', 'Antenna location drawing'),
    ('683481', 1463, 'figure', 'Antenna location drawing'),
    ('635225', 1463, 'figure', 'Antenna location drawing'),
    ('409087', 1465, 'figure', 'Static discharger locations'),
    ('507585', 1463, 'figure', 'Antenna location drawing'),
    ('632016', 1551, 'figure', 'Altitude capture illustration'),
    ('811428', 1890, 'figure', 'Propeller anti-ice ON cycle'),
    ('702836', 1890, 'figure', 'Propeller anti-ice ON cycle');

CREATE TEMP VIEW fcom79_verified_targets AS
SELECT q.id AS question_id, a.id AS aircraft_id, d.id AS document_id,
       pages.pdf_page, pages.kind, pages.label, q.source_reference AS reference_text
FROM fcom79_pages pages
JOIN questions q ON q.source_qid = pages.qid
JOIN question_applicability qa ON qa.question_id = q.id
JOIN aircraft_types a ON a.id = qa.aircraft_id AND a.code = 'ATR72-600'
JOIN technical_document_aircraft da ON da.aircraft_id = a.id
JOIN technical_documents d ON d.id = da.document_id
WHERE q.source_bank = 'ATR 72-600 Prepware (FCOM Revision 79.0)' AND q.source_trusted
  AND q.content_version = 0 AND q.source_reference IS NOT NULL
  AND d.document_type = 'FCOM' AND d.revision = '79.0' AND d.archived_at IS NULL
  AND d.sha256 = '705298895c324f6e615aad3462cc594fa5226d6afdb036c756206f468863455e'
  AND pages.pdf_page <= d.page_count;

DO $$
BEGIN
    IF (SELECT count(*) FROM fcom79_verified_targets) <> 19 THEN
        RAISE EXCEPTION 'The verified FCOM and all 19 original question records must be present.';
    END IF;
END $$;

INSERT INTO question_document_links
    (question_id, aircraft_id, document_id, pdf_page, kind, label, reference_text)
SELECT question_id, aircraft_id, document_id, pdf_page, kind, label, reference_text
FROM fcom79_verified_targets
ON CONFLICT (question_id, aircraft_id, document_id, pdf_page, kind, reference_text) DO NOTHING;

DROP VIEW fcom79_verified_targets;
COMMIT;
