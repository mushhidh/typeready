# ATR 72-600 question bank review

The Prepware bank uses FCOM Revision 79.0 references. The taxonomy groups questions by the topic they test. Original wording, answers, explanations, QIDs, and references remain in the bank.

## Similar questions to review

| Topic | Original QIDs |
|---|---|
| Go-around pushbutton location, including a cross-system overlap | 266534, 979602 |
| Go-around autopilot disengagement | 712574, 438037 |
| Normal DC BUS 1 supply | 392566, 205959 |
| Jet-pump pressure alert | 367696, 801382 |
| Engine-fire control panel | 112272, 783335 |
| Primary roll-control surface | 380471, 748551 |
| Hydraulic pressure-indication units | 275544, 659459 |
| Air-data sensor heating | 732265, 896064 |
| FWS terminology | 642582, 215602 |
| Landing gear retraction benefit | 956916, 554946 |
| Invalid position on the navigation display | 911403, 512291 |
| Flight crew oxygen mask | 266385, 266386 |
| Cargo door control-panel location | 273240, 493432 |
| Takeoff power-lever position | 647418, 647419 |

These are review candidates. Each original entry is available for study under its own QID.

## Source context to confirm

- The review file marks QIDs 487810, 570365, 683481, 635225, 409087, and 507585 with an asterisk and gives no legend for that mark.
- The antenna-location questions (487810, 570365, 683481, 507585), altitude-capture question (632016), and propeller cycle questions (811428, 702836) refer to a drawing, a depicted sequence, or an illustration. Confirm the corresponding FCOM figures when the document and media library is available.

## Verified pages in the supplied FCOM

The staff-only library copy is the supplied ATR 72-600 FCOM labeled Revision 79.0, with a cover and list-of-issues entry dated 10 October 2025. The [link script](scripts/link-fcom79-pilot.sql) binds its links to the exact PDF checksum.

| Questions | Physical PDF pages | Verification |
|---|---|---|
| All 10 Electrical Power pilot questions | 1650–1651 | DSC.24.2, printed DC Power pages 06–07 |
| Antenna drawing QIDs 487810, 570365, 683481, 635225, and 507585 | 1463 | The drawing identifies the listed positions. The third VHF position has an installation note that continues on page 1464. |
| Static discharger QID 409087 | 1465 | The figure identifies locations. The question's wording about purpose is broader than the figure and remains an editorial review item. |
| Altitude capture QID 632016 | 1551 | The figure is on printed Operation page 07. The original citation says page 06. |
| Propeller anti-ice QIDs 811428 and 702836 | 1890 | The illustrated cycle on this page is labeled ON. The adjacent page depicts a different mode. |

Original questions, answers, and reference text were retained. Learner access to the FCOM remains disabled.

## Numbered reference audit

Of the 180 questions, 123 cite a printed or physical FCOM page. The pilot and [follow-up audit](scripts/link-fcom79-page-references.sql) now cover 122 of those 123. The pilot also linked two section-only references, for 124 verified page links in total. The other 55 section-only references remain outside this numbered-page pass.

| QID | Source citation issue | Result |
|---|---|---|
| 139752 | The original cites printed Auto Flight Operation page 06. | Linked the Altitude Hold Mode description on printed page 07, physical PDF page 1551. |
| 506816 | The original points to PDF page 1610 onward. | Linked the VHF Communication System description on PDF page 1597. |
| 266385, 266386 | The original identifies DSC.35.1. | The cited physical page 2351 is correct and its footer identifies DSC.35.2. |
| 979602 | The original cites the power-lever discussion on PDF page 2440. | Linked the explicit go-around pushbutton location at PDF page 1510. |
| 516698 | The antenna drawing lists HF, while the installation note in Communications distinguishes HF 2 when installed. | Left unlinked pending clarification of what the question means by the optional HF installation. |
