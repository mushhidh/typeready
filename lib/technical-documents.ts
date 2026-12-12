import { cache } from 'react';
import { database } from './database';
import { isLocalEditor } from './local-access';
import { signedInLearner } from './study-learner';

export const documentAccess = cache(async () => {
  const [learner, editor] = await Promise.all([signedInLearner(), isLocalEditor()]);
  return { learner: Boolean(learner), editor };
});

export async function viewableDocument(id: bigint) {
  const { learner, editor } = await documentAccess();
  if (!learner && !editor) return null;
  return database().technical_documents.findFirst({
    where: { id, ...(editor ? {} : { learner_access: true, archived_at: null }) },
    select: {
      id: true, title: true, document_type: true, revision: true, effective_on: true, original_filename: true,
      page_count: true, byte_length: true, archived_at: true,
      technical_document_aircraft: { select: { aircraft_types: { select: { name: true } } } },
    },
  });
}

export async function visibleQuestionDocuments(ids: bigint[], aircraftId: bigint | null) {
  if (!ids.length) return [];
  const { learner, editor } = await documentAccess();
  if (!learner && !editor) return [];
  if (aircraftId === null) {
    const rows = await database().$queryRaw<{
      question_id: bigint; document_id: bigint; pdf_page: number; pdf_pages: string | null; reference_text: string; title: string; revision: string;
    }[]>`
      SELECT r.*, d.title, d.revision FROM regulations_question_references r
      JOIN technical_documents d ON d.id = r.document_id
      WHERE r.question_id = ANY(${ids}::bigint[]) AND d.archived_at IS NULL
        AND (${editor} OR d.learner_access)
    `;
    return rows.map(({ title, revision, ...row }) => ({
      ...row, id: row.question_id, kind: 'reference', label: null,
      technical_document_aircraft: { technical_documents: { title, revision } },
    }));
  }
  return database().question_document_links.findMany({
    where: {
      question_id: { in: ids }, aircraft_id: aircraftId,
      technical_document_aircraft: { technical_documents: {
        archived_at: null,
        ...(editor ? {} : { learner_access: true }),
      } },
    },
    select: {
      id: true, question_id: true, document_id: true, pdf_page: true, pdf_pages: true, kind: true, label: true, reference_text: true,
      technical_document_aircraft: { select: { technical_documents: { select: { title: true, revision: true } } } },
    },
    orderBy: { id: 'asc' },
  });
}

export type VisibleQuestionDocument = Awaited<ReturnType<typeof visibleQuestionDocuments>>[number];
