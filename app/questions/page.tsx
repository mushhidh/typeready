import Link from 'next/link';
import { appPath } from '../../lib/app-path';
import { database } from '../../lib/database';
import { selectedAircraft } from '../../lib/aircraft';
import { parseId } from '../../lib/atr';
import { isLocalEditor } from '../../lib/local-access';
import { bulkDraftWhere, difficultyLabel, questionNumber, questionStatuses, questionTypes } from '../../lib/question-bank';
import { importDeletionFingerprint, importedQuestions } from '../../lib/imported-questions';
import { signedInLearner } from '../../lib/study-learner';
import BulkPublish from './bulk-publish';
import ReportLink from '../admin/reports/report-link';
import DeleteImports from './delete-imports';
import type { Prisma } from '../../generated/prisma/client';

type Filters = { q?: string; aircraft?: string; system?: string; subtopic?: string; concept?: string; status?: string; page?: string; removed?: string; notice?: string; published?: string; skipped?: string };
const pageSize = 35;

export default async function Questions({ searchParams }: { searchParams: Promise<Filters> }) {
  const [filters, selected, editor] = await Promise.all([searchParams, selectedAircraft(), isLocalEditor()]);
  const db = database();
  const variants = await db.aircraft_types.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } });
  const aircraft = variants.find((variant) => variant.id === parseId(filters.aircraft)) ?? selected;
  const search = typeof filters.q === 'string' ? filters.q.trim().slice(0, 150) : '';
  const requestedSystem = parseId(filters.system);
  const status = editor && typeof filters.status === 'string' && Object.hasOwn(questionStatuses, filters.status) ? filters.status : '';
  const systems = await db.subjects.findMany({
    where: { aircraft_id: aircraft.id }, orderBy: { name: 'asc' }, select: {
      id: true, name: true, subject_subtopics: { orderBy: { name: 'asc' }, select: {
        id: true, name: true, knowledge_concepts: { select: { id: true, name: true }, orderBy: { name: 'asc' } },
      } },
    },
  });
  const system = systems.find((entry) => entry.id === requestedSystem);
  const subtopic = system?.subject_subtopics.find((entry) => entry.id === parseId(filters.subtopic));
  const concept = subtopic?.knowledge_concepts.find((entry) => entry.id === parseId(filters.concept));
  const where: Prisma.questionsWhereInput = {
    question_applicability: { some: { aircraft_id: aircraft.id, subject_id: system?.id, subtopic_id: subtopic?.id, concept_id: concept?.id } },
    status: editor ? status || undefined : 'published',
    ...(search ? { OR: [{ prompt: { contains: search, mode: 'insensitive' } }, { source_qid: { contains: search, mode: 'insensitive' } },
      ...(/^TR-\d+$/i.test(search) ? [{ id: parseId(search.slice(3).replace(/^0+/, '')) ?? BigInt(0) }] : [])] } : {}),
  };
  const admin = editor && Boolean((await signedInLearner())?.is_admin);
  const [total, counts, imports, publishedForDownload, bulkDraftCount] = await Promise.all([
    db.questions.count({ where }),
    editor ? db.questions.groupBy({ by: ['status'], where: { question_applicability: { some: { aircraft_id: aircraft.id } } }, _count: { _all: true } }) : [],
    admin ? db.questions.findMany({
      where: { ...importedQuestions, regulations: false }, select: { id: true }, orderBy: { id: 'asc' },
    }) : [],
    db.questions.count({ where: { status: 'published', question_applicability: { some: {
      aircraft_id: aircraft.id, subject_id: system?.id,
    } } } }),
    admin ? db.questions.count({ where: bulkDraftWhere(aircraft.id) }) : 0,
  ]);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(pages, Math.max(1, Number.parseInt(filters.page ?? '1', 10) || 1));
  const questions = await db.questions.findMany({
    where, orderBy: { id: 'asc' }, skip: (page - 1) * pageSize, take: pageSize,
    select: { id: true, source_qid: true, prompt: true, status: true, difficulty: true, question_type: true,
      question_applicability: { select: { aircraft_id: true, subjects: { select: { name: true, aircraft_types: { select: { name: true } } } },
        subject_subtopics: { select: { name: true } }, knowledge_concepts: { select: { name: true } },
      } },
    },
  });
  const tally = new Map<string, number>(counts.map((item) => [item.status, item._count._all] as const));
  const query = new URLSearchParams({ aircraft: String(aircraft.id) });
  if (search) query.set('q', search);
  if (system) query.set('system', String(system.id));
  if (subtopic) query.set('subtopic', String(subtopic.id));
  if (concept) query.set('concept', String(concept.id));
  if (status) query.set('status', status);
  const pageUrl = (number: number) => '/questions?' + new URLSearchParams([...query, ['page', String(number)]]);
  return <main className="shell bank experience-screen">
    <header className="bank-heading"><div><h1>Aircraft Systems Question Bank</h1><p>{aircraft.name} · {editor ? 'Manage your aircraft knowledge library' : 'Published questions'}</p></div>
      {editor && <Link className="button" href={'/questions/new?aircraft=' + aircraft.id}>Add question</Link>}
    </header>
    <Link href="/questions/regulations">Rules &amp; Regulations bank</Link>
    {editor && <>
      {admin && <ReportLink bank="aircraft" />}
      {filters.published && /^\d{1,9}$/.test(filters.published) && <p role="status">Published {filters.published} drafts.
        {filters.skipped && /^\d{1,9}$/.test(filters.skipped) && Number(filters.skipped) > 0 && ' ' + filters.skipped + ' stayed in draft because they need corrections.'}</p>}
      {filters.notice === 'drafts-changed' && <p role="status">The draft list changed. Check the updated count and confirm again.</p>}
      {filters.removed && /^\d{1,9}$/.test(filters.removed) && <p role="status">Deleted {filters.removed} imported questions.</p>}
      {filters.notice === 'imports-changed' && <p role="status">The imported questions changed. Check the updated count and confirm again.</p>}
      <div className="bank-stats">
        {([['', 'Total', Array.from(tally.values()).reduce((sum, count) => sum + count, 0)], ['published', 'Published', tally.get('published') ?? 0],
          ['draft', 'Drafts', tally.get('draft') ?? 0], ['in_review', 'In review', tally.get('in_review') ?? 0]] as const)
          .map(([value, tag, count]) => <Link key={tag} href={'/questions?aircraft=' + aircraft.id + (value ? '&status=' + value : '')}>
            <strong>{count}</strong><span>{tag}</span>
          </Link>)}
      </div>
      <nav className="study-links" aria-label="Question management">
        <Link href="/questions/import">Import</Link><a href={appPath('/questions/export?aircraft=' + aircraft.id)}>Export CSV</a>
        <Link href="/admin/aircraft">Aircraft</Link><Link href="/admin/taxonomy">Taxonomy</Link>
        <Link href="/admin/documents">Document Library</Link><Link href="/admin/question-studio">AI Question Studio</Link>
        {bulkDraftCount > 0 && <BulkPublish aircraft={String(aircraft.id)} name={aircraft.name} count={bulkDraftCount} />}
        {imports.length > 0 && <DeleteImports bank="aircraft" count={imports.length} fingerprint={importDeletionFingerprint(imports.map(({ id }) => id))} />}
      </nav>
    </>}
    <form className="filters">
      <label>Aircraft<select name="aircraft" defaultValue={String(aircraft.id)}>
        {variants.map((variant) => <option key={String(variant.id)} value={String(variant.id)}>{variant.name}</option>)}
      </select></label>
      <label>System<select name="system" defaultValue={String(system?.id ?? '')}>
        <option value="">All systems</option>{systems.map((entry) => <option key={String(entry.id)} value={String(entry.id)}>{entry.name}</option>)}
      </select></label>
      {system && <label>Subtopic<select name="subtopic" defaultValue={String(subtopic?.id ?? '')}>
        <option value="">All subtopics</option>{system.subject_subtopics.map((entry) => <option key={String(entry.id)} value={String(entry.id)}>{entry.name}</option>)}
      </select></label>}
      {subtopic && <label>Concept<select name="concept" defaultValue={String(concept?.id ?? '')}>
        <option value="">All concepts</option>{subtopic.knowledge_concepts.map((entry) => <option key={String(entry.id)} value={String(entry.id)}>{entry.name}</option>)}
      </select></label>}
      {editor && <label>Status<select name="status" defaultValue={status}><option value="">All statuses</option>
        {Object.entries(questionStatuses).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select></label>}
      <label>Search<input name="q" defaultValue={search} placeholder="Question or ID" /></label>
      <button className="button">Apply filters</button>
    </form>
    {publishedForDownload > 0 ? <p><a href={appPath('/questions/offline?aircraft=' + aircraft.id + (system ? '&system=' + system.id : ''))}>Download published questions for offline study</a></p>
      : <p role="status">No published questions are available for this selection. {editor
        ? <>Open a <Link href={'/questions?aircraft=' + aircraft.id + '&status=draft' + (system ? '&system=' + system.id : '')}>draft question</Link>, submit it for technical review, then approve and publish it.</>
        : 'An administrator needs to publish questions before they can be downloaded.'}</p>}
    <p className="muted">{total} {total === 1 ? 'question' : 'questions'}</p>
    {!!questions.length && <div className="bank-table-wrap">
      <table className="bank-table"><thead><tr><th scope="col">Question</th><th scope="col">Difficulty</th>{editor && <th scope="col">Status</th>}</tr></thead>
        <tbody>{questions.map((question) => {
          const assignment = question.question_applicability.find((row) => row.aircraft_id === aircraft.id);
          return <tr key={String(question.id)}><td>
            {editor ? <Link className="bank-question" href={'/questions/edit/' + question.id}>{question.prompt}</Link> : <strong>{question.prompt}</strong>}
            {editor && (question.status === 'draft' || question.status === 'in_review') &&
              <small><Link href={'/questions/edit/' + question.id + '#publication'}>Review and publish</Link></small>}
            <small>{[questionNumber(question.id, question.source_qid), assignment?.subjects.name,
              assignment?.subject_subtopics?.name, assignment?.knowledge_concepts?.name].filter(Boolean).join(' · ')}</small>
            <small>{questionTypes[question.question_type as keyof typeof questionTypes]}
              {question.question_applicability.length > 1 && ' · ' + question.question_applicability.map((entry) => entry.subjects.aircraft_types.name).join(', ')}</small>
          </td><td>{difficultyLabel(question.difficulty)}</td>{editor && <td><span className="bank-status" data-status={question.status}>
            {questionStatuses[question.status as keyof typeof questionStatuses]}</span></td>}</tr>;
        })}</tbody>
      </table>
    </div>}
    {!total && <p>No questions match these filters.</p>}
    {pages > 1 && <nav className="pagination" aria-label="Question bank pages">
      {page > 1 && <Link href={pageUrl(page - 1)}>Previous</Link>}<span>Page {page} of {pages}</span>
      {page < pages && <Link href={pageUrl(page + 1)}>Next</Link>}
    </nav>}
  </main>;
}
