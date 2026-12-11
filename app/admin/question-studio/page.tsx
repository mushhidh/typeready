import { notFound } from 'next/navigation';
import Link from 'next/link';
import { database } from '../../../lib/database';
import { selectedAircraft } from '../../../lib/aircraft';
import { isLocalEditor } from '../../../lib/local-access';
import { studyAiEnabled } from '../../../lib/study-ai';
import StudioForm from './studio-form';

export default async function QuestionStudio() {
  if (!(await isLocalEditor())) notFound();
  const aircraft = await selectedAircraft();
  const db = database();
  const [documents, systems, drafts] = await Promise.all([
    db.technical_document_aircraft.findMany({
      where: { aircraft_id: aircraft.id, technical_documents: { archived_at: null } },
      select: { document_id: true, technical_documents: { select: { title: true, revision: true } } },
    }),
    db.subjects.findMany({ where: { aircraft_id: aircraft.id }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    db.questions.findMany({
      where: { status: 'draft', source_bank: 'ai-studio', question_applicability: { some: { aircraft_id: aircraft.id } } },
      select: { id: true, prompt: true }, orderBy: { id: 'desc' }, take: 30,
    }),
  ]);
  return (
    <main className="shell bank">
      <p className="eyebrow">{aircraft.name}</p>
      <h1>AI Question Studio</h1>
      {!studyAiEnabled() ? <p className="panel">AI generation is unavailable on this server.</p>
        : documents.length && systems.length ? <StudioForm
          documents={documents.map(({ document_id, technical_documents: doc }) => ({ id: String(document_id), name: doc.title + ' · Rev ' + doc.revision }))}
          systems={systems.map(({ id, name }) => ({ id: String(id), name }))}
        /> : <p>Add an applicable source document and system to generate a draft.</p>}
      <section className="panel">
        <h2>Drafts awaiting technical review</h2>
        {drafts.length ? <ul>{drafts.map(({ id, prompt }) => <li key={String(id)}><Link href={'/questions/edit/' + id}>{prompt}</Link></li>)}</ul>
          : <p>There are no AI drafts for this aircraft.</p>}
      </section>
    </main>
  );
}
