import { selectedAircraft } from '../../../lib/aircraft';
import { parseId } from '../../../lib/atr';
import { bankHeaders, csvRow } from '../../../lib/bank-tabular';
import { database } from '../../../lib/database';
import { isLocalEditor } from '../../../lib/local-access';
import { questionNumber } from '../../../lib/question-bank';

export async function GET(request: Request) {
  if (!await isLocalEditor()) return new Response(null, { status: 404 });
  const query = new URL(request.url).searchParams;
  const regulations = query.get('bank') === 'regulations';
  const rows = [csvRow(regulations ? [...bankHeaders, 'Jurisdiction or issuing authority'] : bankHeaders)];
  if (!query.has('template') && regulations) {
    const db = database();
    const [questions, references] = await Promise.all([
      db.questions.findMany({ where: { regulations: true }, orderBy: { id: 'asc' },
        include: { subjects: { select: { name: true } }, answer_options: { orderBy: { id: 'asc' } } } }),
      db.$queryRaw<{ question_id: bigint; pdf_page: number; pdf_pages: string | null; original_filename: string; revision: string }[]>`
        SELECT r.question_id, r.pdf_page, r.pdf_pages, d.original_filename, d.revision FROM regulations_question_references r
        JOIN technical_documents d ON d.id = r.document_id WHERE d.archived_at IS NULL
      `,
    ]);
    const byQuestion = new Map(references.map(reference => [reference.question_id, reference]));
    for (const item of questions) {
      const link = byQuestion.get(item.id);
      const options = Array.from({ length: 8 }, (_, index) => item.answer_options[index]?.answer_text ?? '');
      const correct = item.answer_options.flatMap((option, index) => option.is_correct ? [String.fromCharCode(65 + index)] : []).join(';');
      rows.push(csvRow([questionNumber(item.id, item.source_qid), '', item.subjects.name, item.subtopic, item.regulation_concept,
        item.question_type, item.prompt, ...options, correct, item.explanation, item.difficulty, item.revision_importance,
        '', link?.revision, item.source_reference, link?.original_filename, link?.pdf_pages ?? link?.pdf_page, '', item.status, item.regulation_authority]));
    }
  } else if (!query.has('template')) {
    const aircraft = parseId(query.get('aircraft')) ?? (await selectedAircraft()).id;
    const questions = await database().questions.findMany({
      where: { regulations: false, question_applicability: { some: { aircraft_id: aircraft } } },
      include: { answer_options: { orderBy: { id: 'asc' } }, question_applicability: {
        include: { subjects: { include: { aircraft_types: true } }, subject_subtopics: true, knowledge_concepts: true,
          question_document_links: { where: { kind: 'reference', technical_document_aircraft: { technical_documents: { archived_at: null } } },
            orderBy: { id: 'asc' }, include: { technical_document_aircraft: { include: { technical_documents: true } } } },
        },
      } }, orderBy: { id: 'asc' },
    });
    for (const item of questions) {
      const selected = item.question_applicability.find((entry) => entry.aircraft_id === aircraft)!;
      const options = Array.from({ length: 8 }, (_, index) => item.answer_options[index]?.answer_text ?? '');
      const correct = item.answer_options.flatMap((option, index) => option.is_correct ? [String.fromCharCode(65 + index)] : []).join(';');
      const link = selected.question_document_links.find((entry) => entry.reference_text === (item.source_reference ?? ''));
      const manual = link?.technical_document_aircraft.technical_documents;
      rows.push(csvRow([questionNumber(item.id, item.source_qid),
        item.question_applicability.map((entry) => entry.subjects.aircraft_types.code).join(';'),
        selected.subjects.name, selected.subject_subtopics?.name, selected.knowledge_concepts?.name,
        item.question_type, item.prompt, ...options, correct, item.explanation, item.difficulty, item.revision_importance,
        manual?.title ?? item.source_bank, manual?.revision ?? '', item.source_reference, manual?.original_filename, link?.pdf_pages ?? link?.pdf_page, '', item.status]));
    }
  }
  return new Response('\ufeff' + rows.join('\r\n') + '\r\n', { headers: {
    'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'private, no-store',
    'Content-Disposition': 'attachment; filename="typeready-' + (regulations ? 'regulations' : 'aircraft')
      + (query.has('template') ? '-import-template.csv' : '-question-bank.csv') + '"',
  } });
}
