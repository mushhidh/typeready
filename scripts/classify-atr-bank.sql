\set ON_ERROR_STOP on
BEGIN;

CREATE TEMP TABLE atr_labels (
    qid text PRIMARY KEY,
    system text NOT NULL,
    subtopic text NOT NULL,
    concept text NOT NULL
) ON COMMIT DROP;

INSERT INTO atr_labels
SELECT qid, system, subtopic, concept
FROM (VALUES
    ('Air conditioning','Pack operation','Pack supply and distribution','560758 319533 151352'),
    ('Air conditioning','Pack operation','Pack valve, flow and protection','661535 184664 606070'),
    ('Air conditioning','Ventilation','Cabin recirculation','396973'),
    ('Air conditioning','Ventilation','Smoke ventilation and isolation','956719 277671 399907'),
    ('Pressurization','Automatic control','Pressure-control components and inputs','200437 927029 727101'),
    ('Pressurization','Automatic control','Panel control and testing','971238 970098'),
    ('Pressurization','Pressure protection','Differential pressure limits','993926 536162'),
    ('Pressurization','Alternate modes','Manual pressure control and ditching','536178 740691'),
    ('Pressurization','Alternate modes','Dump function','273772'),
    ('Auto flight','Go-around','Go-around controls and autopilot disengagement','266534 712574 438037'),
    ('Auto flight','Go-around','Flight director mode changes','527086 831688 462591 730106'),
    ('Auto flight','Go-around','FMS missed-approach activation','776926'),
    ('Auto flight','Altitude modes','Altitude hold and capture','139752 632016'),
    ('Fuel','Fuel system alerts','Jet-pump pressure alert','367696 801382'),
    ('Fuel','Fuel system alerts','FMS and FCU fuel mismatch','686689 742244 557338 688005 207256'),
    ('Fuel','Fuel system alerts','Tank imbalance alert','717801 810600 137203'),
    ('Dimensions and areas','Airframe locations','Static discharger locations and purpose','842901 418604 518519 570555 409087'),
    ('Dimensions and areas','Airframe locations','Antenna location drawing','487810 570365 683481 635225'),
    ('Dimensions and areas','Airframe locations','External-air inlet locations','343560'),
    ('Communications','Radio systems','VHF radio and installations','506816 507585 510249'),
    ('Communications','Radio systems','Long-range and optional radio installations','516698 613619'),
    ('Communications','Audio and cabin communications','Audio selection controls','876470 856672'),
    ('Communications','Audio and cabin communications','Passenger address and interphone','340755 273904'),
    ('Communications','Emergency communications','Emergency locator transmitter','782075'),
    ('Electrical power','DC generation','Normal DC BUS 1 supply','392566 205959'),
    ('Electrical power','DC generation','Normal DC BUS 2 supply','175017'),
    ('Electrical power','Service and ground handling','DC service bus availability','309321 546654 886617'),
    ('Electrical power','Service and ground handling','Ground handling bus loads','907859 712916'),
    ('Electrical power','Load protection','BPCU utility bus load shedding','757207'),
    ('Electrical power','External power','External electrical power source','939648'),
    ('Equipment and furnishings','Flight deck access','Door-call purpose and participants','511277 408636 346675 480672 428340 336131'),
    ('Equipment and furnishings','Flight deck access','Cockpit door protection','959346'),
    ('Equipment and furnishings','Cabin equipment','Cabin furnishings and attendant panel','959035 394782'),
    ('Equipment and furnishings','Emergency equipment','Aircraft flashlight','854687'),
    ('Fire protection','Engine fire protection','Engine fire detection and extinguishing','396337 746553 646425'),
    ('Fire protection','Engine fire protection','Engine fire panel and squib indication','112272 688943 783335'),
    ('Fire protection','Smoke and fire monitoring','Cargo smoke detection','173494 119077'),
    ('Fire protection','Smoke and fire monitoring','Fire protection scope and warnings','914253 512875'),
    ('Flight controls','Primary flight controls','Primary control surfaces and axes','380471 712630 111807 748551'),
    ('Flight controls','High lift and spoilers','Flap and spoiler functions','261070 127218'),
    ('Flight controls','Automatic control and trim','Yaw damper and yaw autotrim','759237 803004'),
    ('Flight controls','Automatic control and trim','Trim purpose and mistrim indication','332681 907078'),
    ('Hydraulic power','Hydraulic generation and indication','Pressure display systems and units','275544 909336 659459'),
    ('Hydraulic power','Hydraulic generation and indication','Hydraulic pump function','961308'),
    ('Hydraulic power','Hydraulic consumers','Normal and emergency braking supply','172606 199456'),
    ('Hydraulic power','Hydraulic consumers','Flight and ground control consumers','432461 364946'),
    ('Hydraulic power','Hydraulic warnings','Overheat and low-level indications','706706 300848'),
    ('Ice and rain protection','Propeller anti-icing','Propeller heating cycle and function','811428 702836 311473'),
    ('Ice and rain protection','Window heating','Windshield-heat test and indications','382440 559217 639119 419130'),
    ('Ice and rain protection','Window heating','Window heating function','572377'),
    ('Ice and rain protection','Air-data protection','Air-data sensor heating','732265 896064'),
    ('Indicating and recording systems','Flight warning system','Takeoff alert inhibition logic','181536 771036 836432 864371'),
    ('Indicating and recording systems','Flight warning system','FWS terminology','642582 215602'),
    ('Indicating and recording systems','Electronic checklists','Checklist color conventions','372403 747084 732218 754280'),
    ('Landing gear','Gear operation and indication','Gear actuation and selector','337902 870213'),
    ('Landing gear','Gear operation and indication','Downlock indication','728737'),
    ('Landing gear','Gear operation and indication','Effect of gear retraction','956916 554946'),
    ('Landing gear','Ground control','Nose-wheel steering','910689 148885'),
    ('Landing gear','Ground control','Braking, antiskid and parking brake','360355 652605 982762'),
    ('Navigation','Weather radar','Radar operating modes','208303 270074 643605 481698'),
    ('Navigation','Weather radar','Weather return intensity colors','251928 450313 998083 990776'),
    ('Navigation','Navigation display','Invalid position indication','911403 512291'),
    ('Oxygen','Passenger oxygen','Passenger supply control and indication','984269 685043 113724 682395 628018'),
    ('Oxygen','Passenger oxygen','Passenger mask stowage and purpose','703182 371154'),
    ('Oxygen','Flight crew oxygen','Flight crew mask and purpose','266385 220447 266386'),
    ('Doors','Cargo door','Cargo door electrical operation and controls','390369 512234 811144 273240 493432'),
    ('Doors','Cargo door','Cargo door construction','271865 912650'),
    ('Doors','Entry and exit doors','Entry door function','883090'),
    ('Doors','Door alerts','Unlocked door in-flight warning','409010 318543'),
    ('Power plant','Engine indications','ITT indications and validity','974157 562805 236506 643035 151786'),
    ('Power plant','Engine indications','Propeller low-pitch indication','234684'),
    ('Power plant','Power levers','Takeoff and reverse lever functions','647418 810081 647419'),
    ('Power plant','Power levers','Go-around pushbutton location','979602')
) AS labels(system, subtopic, concept, qids)
CROSS JOIN LATERAL unnest(string_to_array(qids, ' ')) AS qid;

CREATE TEMP VIEW atr_question_labels AS
SELECT qa.question_id, qa.aircraft_id, qa.subject_id, labels.subtopic, labels.concept
FROM atr_labels labels
JOIN questions q ON q.source_qid = labels.qid
JOIN question_applicability qa ON qa.question_id = q.id
JOIN aircraft_types a ON a.id = qa.aircraft_id
JOIN subjects s ON s.id = qa.subject_id AND s.name = labels.system
WHERE a.code = 'ATR72-600'
  AND q.source_bank = 'ATR 72-600 Prepware (FCOM Revision 79.0)' AND q.source_trusted;

DO $$
BEGIN
    IF (SELECT count(*) FROM atr_labels) <> 180 OR (SELECT count(*) FROM atr_question_labels) <> 180 THEN
        RAISE EXCEPTION 'Expected all 180 trusted ATR 72-600 QIDs in their original systems.';
    END IF;
END $$;

INSERT INTO subject_subtopics (subject_id, name)
SELECT DISTINCT subject_id, subtopic FROM atr_question_labels
ON CONFLICT (subject_id, name) DO NOTHING;

INSERT INTO knowledge_concepts (subtopic_id, name)
SELECT DISTINCT st.id, labels.concept
FROM atr_question_labels labels
JOIN subject_subtopics st ON st.subject_id = labels.subject_id AND st.name = labels.subtopic
ON CONFLICT (subtopic_id, name) DO NOTHING;

UPDATE question_applicability qa
SET subtopic_id = st.id, concept_id = kc.id
FROM atr_question_labels labels
JOIN subject_subtopics st ON st.subject_id = labels.subject_id AND st.name = labels.subtopic
JOIN knowledge_concepts kc ON kc.subtopic_id = st.id AND kc.name = labels.concept
WHERE qa.question_id = labels.question_id AND qa.aircraft_id = labels.aircraft_id
  AND qa.subtopic_id IS NULL AND qa.concept_id IS NULL;

DROP VIEW atr_question_labels;
COMMIT;
