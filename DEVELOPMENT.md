# TypeReady development progress

The local ATR 72-600 preview supports the published Prepware bank, Study Mode, timed exams, system progress, mistake review, and scheduled revision.

The current aircraft catalog shows ATR42/72-600. The imported bank is attached to the original ATR72-600 record. Administrators can add manufacturers, families, variants, and systems, and can explicitly assign an existing question to another applicable variant. That assignment shares the same question ID, original source, and attempt history. Check applicability before sharing an operational question with another variant.

Subtopics belong to an aircraft system, and knowledge concepts belong to a subtopic. Classifications are attached to a question’s aircraft applicability, so a question can have different classifications for different variants. The 180-question ATR 72-600 bank is classified across 18 systems, 43 subtopics, and 73 concepts. See the [source review notes](QUESTION-BANK-REVIEW.md) for related questions and references to figures.

After importing the original Prepware bank on a fresh installation, apply [the classification script](scripts/classify-atr-bank.sql) with `psql -v ON_ERROR_STOP=1`. It checks the expected QIDs and systems before writing labels and preserves classifications already entered by an administrator.

Mistake Lab groups missed questions by concept. A one-off miss needs one correct answer afterward. A recurring miss needs two consecutive correct answers after the most recent miss. A new miss resets that recovery count. The original attempts remain available and first-pass accuracy stays historical.

Smart Revision puts due questions from concepts with unresolved mistakes first. When a session has room, it adds up to four unattempted related questions, one per concept, after its due questions. A session contains at most 20 questions.

The Technical Document Library stores original, authorized PDFs with their revision, aircraft applicability, and a SHA-256 checksum. Files live in PostgreSQL and are included in its backup archives. New revisions are staff-only until an administrator enables learner access. Question editors can verify and attach a PDF page or figure. Study and exam feedback retain the original reference text and display the verified link only for the matching aircraft and reference version.

## Development checks

- `npm test` checks the question text importer, mistake recovery, and revision ordering.
- `npm run test:db` checks shared applicability and the foreign key constraints in a transaction that rolls back. Use a local TypeReady database with the numbered migrations applied.
- `npm run build` verifies the production build.

Remaining foundation work includes aircraft configurations and broader automated browser coverage. Deployment and backup procedures are in [the private beta runbook](PRIVATE-BETA.md).
