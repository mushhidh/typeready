import { selectedAircraft } from '../../../lib/aircraft';
import { parseId } from '../../../lib/atr';
import { bankHeaders, csvRow } from '../../../lib/bank-tabular';
import { database } from '../../../lib/database';
import { isLocalEditor } from '../../../lib/local-access';
import { questionNumber } from '../../../lib/question-bank';

export async function GET(request: Request) {
  if (!await isLocalEditor()) return new Response(null, { status: 404 });
  const query = new URL(request.url).searchParams;
  const aircraft = parseId(query.get('aircraft')) ?? (await selectedAircraft()).id;
  const rows = [csvRow(bankHeaders)];
  if (!query.has('template')) {
    const questions = await database().questions.findMany({
      where: { question_applicability: { some: { aircraft_id: aircraft } } },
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
        manual?.title ?? item.source_bank, manual?.revision ?? '', item.source_reference, manual?.original_filename, link?.pdf_page, '', item.status]));
    }
  }
  return new Response('\ufeff' + rows.join('\r\n') + '\r\n', { headers: {
    'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'private, no-store',
    'Content-Disposition': 'attachment; filename="' + (query.has('template') ? 'typeready-import-template.csv' : 'typeready-question-bank.csv') + '"',
  } });
}
