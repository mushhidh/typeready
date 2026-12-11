\set ON_ERROR_STOP on
BEGIN;

CREATE TEMP TABLE fcom79_page_audit (
    qid text PRIMARY KEY,
    pdf_page integer NOT NULL,
    kind text NOT NULL,
    label text NOT NULL
) ON COMMIT DROP;

INSERT INTO fcom79_page_audit
SELECT qid, pdf_page, kind, label
FROM (VALUES
    (1473, 'reference', 'Air production and pack operation', '560758 151352 661535'),
    (1476, 'reference', 'Temperature control and pack distribution', '319533'),
    (1478, 'reference', 'Pack flow selection', '184664'),
    (1477, 'reference', 'Pack overheat protection', '606070'),
    (1479, 'reference', 'Recirculation fan control', '396973'),
    (1475, 'reference', 'Aircraft ventilation and smoke protection', '956719 277671'),
    (1483, 'reference', 'Flight deck ventilation isolation', '399907'),
    (1493, 'reference', 'Cabin pressure control and relief', '200437 927029 993926 536162'),
    (1494, 'reference', 'Pressurization dump function', '273772'),
    (1495, 'reference', 'Manual pressure control and ditching mode', '536178 740691'),
    (1500, 'reference', 'AUTO PRESS panel controls', '971238 970098'),
    (1496, 'reference', 'Ambient pressure sensor', '727101'),
    (1510, 'reference', 'Go-around pushbuttons and modes', '266534 712574 527086 831688 462591 776926 438037 730106 979602'),
    (1551, 'reference', 'Altitude Hold Mode', '139752'),
    (1840, 'reference', 'Fuel system monitoring and alerts', '367696 686689 742244 557338 717801 810600 688005 137203 207256 801382'),
    (1465, 'figure', 'Static discharger locations', '842901 418604 518519 570555'),
    (1471, 'reference', 'External-air inlet locations', '343560'),
    (1597, 'reference', 'VHF communication system', '506816'),
    (1735, 'reference', 'Door Call Panel', '511277 408636 346675 480672 336131'),
    (1850, 'figure', 'Hydraulic pressure indication', '275544 909336 432461 364946 659459'),
    (1900, 'reference', 'Windshield heat controller test', '382440 559217 639119 419130'),
    (2040, 'reference', 'Takeoff alert inhibition', '181536 771036 836432 864371'),
    (2050, 'reference', 'Electronic checklist color coding', '372403 747084 732218 754280'),
    (2200, 'reference', 'Weather radar operating modes and returns', '208303 251928 450313 998083 990776 270074 643605 481698'),
    (2300, 'reference', 'Navigation display position indication', '911403 512291'),
    (2350, 'reference', 'Passenger oxygen supply pushbutton', '984269 685043 113724 371154 682395 628018'),
    (2351, 'figure', 'Flight crew oxygen mask', '266385 266386'),
    (2390, 'reference', 'Cargo door electrical operation', '390369 512234 811144'),
    (2390, 'figure', 'External cargo door operating panel', '273240 493432'),
    (2401, 'reference', 'Door unlocked in-flight alert', '409010 318543'),
    (2389, 'reference', 'Cargo door construction', '271865 912650'),
    (2387, 'reference', 'Entry door description', '883090'),
    (2450, 'reference', 'ITT indicator and validity', '974157 562805 236506 643035 151786'),
    (2451, 'reference', 'Propeller low-pitch indication', '234684'),
    (2440, 'reference', 'Power-lever positions and reverse protection', '647418 810081 647419')
) AS verified(pdf_page, kind, label, qids)
CROSS JOIN LATERAL unnest(string_to_array(qids, ' ')) AS qid;

CREATE TEMP VIEW fcom79_page_audit_targets AS
SELECT q.id AS question_id, a.id AS aircraft_id, d.id AS document_id,
       pages.pdf_page, pages.kind, pages.label, q.source_reference AS reference_text
FROM fcom79_page_audit pages
JOIN questions q ON q.source_qid = pages.qid
JOIN question_applicability qa ON qa.question_id = q.id
JOIN aircraft_types a ON a.id = qa.aircraft_id AND a.code = 'ATR72-600'
JOIN technical_document_aircraft da ON da.aircraft_id = a.id
JOIN technical_documents d ON d.id = da.document_id
WHERE q.source_bank = 'ATR 72-600 Prepware (FCOM Revision 79.0)' AND q.source_trusted
  AND q.content_version = 0 AND q.source_reference ~* '(Page[[:space:]]+[0-9]+|PDF p\.[0-9]+)'
  AND d.document_type = 'FCOM' AND d.revision = '79.0' AND d.archived_at IS NULL
  AND d.sha256 = '705298895c324f6e615aad3462cc594fa5226d6afdb036c756206f468863455e'
  AND pages.pdf_page <= d.page_count;

DO $$
BEGIN
    IF (SELECT count(*) FROM fcom79_page_audit) <> 105 OR (SELECT count(*) FROM fcom79_page_audit_targets) <> 105 THEN
        RAISE EXCEPTION 'The verified FCOM and all 105 original audited question records must be present.';
    END IF;
END $$;

INSERT INTO question_document_links
    (question_id, aircraft_id, document_id, pdf_page, kind, label, reference_text)
SELECT question_id, aircraft_id, document_id, pdf_page, kind, label, reference_text
FROM fcom79_page_audit_targets
ON CONFLICT (question_id, aircraft_id, document_id, pdf_page, kind, reference_text) DO NOTHING;

DROP VIEW fcom79_page_audit_targets;
COMMIT;
