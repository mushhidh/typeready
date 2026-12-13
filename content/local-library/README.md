# TypeReady study library export

This snapshot contains 436 aircraft questions, 406 regulations questions, and 11 reference PDFs exported from the local TypeReady library. The export includes question prompts, answers, explanations, catalog assignments, and PDF references. It excludes accounts, credentials, session history, attempts, and report records.

- `banks/aircraft.json` and `banks/regulations.json` contain the questions and their answer options, applicability, and references.
- `catalog.json` provides aircraft and subject metadata keyed by the source IDs.
- `documents.json` maps document IDs to PDF paths and includes revisions, page counts, and SHA-256 checksums.
- `documents/` holds the original PDF bytes.

IDs are from the source database and are represented as strings where PostgreSQL uses big integers. This is a content snapshot. TypeReady's container does not import it automatically.
