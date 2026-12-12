ALTER TABLE question_document_links ADD COLUMN IF NOT EXISTS pdf_pages text;
ALTER TABLE regulations_question_references ADD COLUMN IF NOT EXISTS pdf_pages text;
