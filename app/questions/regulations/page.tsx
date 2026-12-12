import Link from 'next/link';
import { database } from '../../../lib/database';
import { isLocalEditor } from '../../../lib/local-access';
import { signedInLearner } from '../../../lib/study-learner';
import { bulkDraftWhere, questionNumber, questionStatuses } from '../../../lib/question-bank';
import { appPath } from '../../../lib/app-path';
import { parseId } from '../../../lib/atr';
import { importedQuestions, importDeletionFingerprint } from '../../../lib/imported-questions';
import BulkPublish from '../bulk-publish';
import DeleteImports from '../delete-imports';
import ReportLink from '../../admin/reports/report-link';

export default async function RegulationsBank({ searchParams }: {
  searchParams: Promise<{ q?: string; page?: string; status?: string; topic?: string; published?: string; skipped?: string; removed?: string; notice?: string }>;
}) {
  const [params, editor, learner] = await Promise.all([searchParams, isLocalEditor(), signedInLearner()]);
  const q = typeof params.q === 'string' ? params.q.trim().slice(0, 150) : '';
  const status = editor && typeof params.status === 'string' && Object.hasOwn(questionStatuses, params.status) ? params.status : '';
  const topic = parseId(params.topic);
  const where = { regulations: true, status: editor ? status || undefined : 'published', subject_id: topic ?? undefined,
    ...(q ? { OR: [{ prompt: { contains: q, mode: 'insensitive' as const } }, { source_qid: q }] } : {}) };
  const db = database();
  const [total, drafts, imports, topics] = await Promise.all([
    db.questions.count({ where }),
    learner?.is_admin ? db.questions.count({ where: bulkDraftWhere(null) }) : 0,
    learner?.is_admin ? db.questions.findMany({ where: { ...importedQuestions, regulations: true }, select: { id: true }, orderBy: { id: 'asc' } }) : [],
    db.subjects.findMany({ where: { aircraft_id: null, questions: { some: { regulations: true, status: editor ? undefined : 'published' } } },
      select: { id: true, name: true }, orderBy: { name: 'asc' } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / 35));
  const page = Math.min(pages, Math.max(1, Number.parseInt(params.page ?? '1', 10) || 1));
  const rows = await db.questions.findMany({ where, orderBy: { id: 'desc' }, skip: (page - 1) * 35, take: 35,
    select: { id: true, source_qid: true, prompt: true, status: true, regulation_authority: true, subtopic: true,
      regulation_concept: true, subjects: { select: { name: true } } } });
  const pageUrl = (number: number) => '/questions/regulations?' + new URLSearchParams({ q, status, topic: topic ? String(topic) : '', page: String(number) });
  return <main className="shell bank">
    <Link href="/questions">← Aircraft question bank</Link>
    <h1>Rules &amp; Regulations Question Bank</h1>
    <nav className="study-links">
      <Link href="/study/regulations">Study and practice exams</Link>
      {editor && <Link href="/questions/import?bank=regulations">Import regulations</Link>}
      {editor && <a href={appPath('/questions/export?bank=regulations')}>Export CSV</a>}
      {editor && <Link href="/questions/regulations?status=in_review">Technical review queue</Link>}
      {learner?.is_admin && <ReportLink bank="regulations" />}
      {drafts > 0 && <BulkPublish aircraft="regulations" name="Rules & Regulations" count={drafts} />}
      {imports.length > 0 && <DeleteImports bank="regulations" count={imports.length} fingerprint={importDeletionFingerprint(imports.map(({ id }) => id))} />}
    </nav>
    {params.published && /^\d+$/.test(params.published) && <p role="status">Published {params.published} drafts.</p>}
    {params.notice === 'drafts-changed' && <p role="status">The draft list changed. Review the count and confirm again.</p>}
    {params.removed && /^\d+$/.test(params.removed) && <p role="status">Deleted {params.removed} imported regulations questions.</p>}
    {params.notice === 'imports-changed' && <p role="status">The imported questions changed. Review the count and confirm again.</p>}
    <form className="filters">
      <label>Search questions<input type="search" name="q" defaultValue={q} /></label>
      <label>Topic<select name="topic" defaultValue={topic ? String(topic) : ''}>
        <option value="">All topics</option>{topics.map(row => <option key={String(row.id)} value={String(row.id)}>{row.name}</option>)}
      </select></label>
      {editor && <label>Status<select name="status" defaultValue={status}>
        <option value="">All statuses</option>{Object.entries(questionStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>}
      <button className="button">Search</button>
    </form>
    {!rows.length && <p>No matching questions.</p>}
    <ul className="question-list">{rows.map(row => <li key={String(row.id)}>
      <small>{[row.subjects.name, row.subtopic, row.regulation_concept, row.regulation_authority,
        questionNumber(row.id, row.source_qid), editor && row.status].filter(Boolean).join(' · ')}</small>
      <p>{editor ? <Link href={'/questions/edit/' + row.id}>{row.prompt}</Link> : row.prompt}</p>
    </li>)}</ul>
    {pages > 1 && <nav className="pagination" aria-label="Question bank pages">
      {page > 1 && <Link href={pageUrl(page - 1)}>Previous</Link>}<span>Page {page} of {pages}</span>
      {page < pages && <Link href={pageUrl(page + 1)}>Next</Link>}
    </nav>}
  </main>;
}
