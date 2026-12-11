import Link from 'next/link';
import { selectedAircraft } from '../../../../lib/aircraft';
import { knowledgeStatus } from '../../../../lib/adaptive-learning';
import { questionProgress } from '../../../../lib/learning-progress';
import { learnerEmail } from '../../../../lib/study-learner';
import { KnowledgeProfile } from '../knowledge-profile';

const statuses = ['Not attempted', 'Learning', 'Weak', 'Familiar', 'Mastered', 'Revision due'];

export default async function Profile({ searchParams }: { searchParams: Promise<{ status?: string; system?: string; page?: string }> }) {
  const [aircraft, email, query] = await Promise.all([selectedAircraft(), learnerEmail(), searchParams]);
  const questions = await questionProgress(email, aircraft.id);
  const systems = new Map(questions.map((question) => [String(question.subjectId), question.system]));
  const validStatus = statuses.includes(query.status ?? '') ? query.status : '';
  const system = systems.has(query.system ?? '') ? query.system : '';
  const matches = questions.filter((question) => (!system || String(question.subjectId) === system)
    && (!validStatus || knowledgeStatus(question) === validStatus));
  const size = 20;
  const last = Math.max(1, Math.ceil(matches.length / size));
  const page = Math.max(1, Math.min(last, Number.parseInt(query.page ?? '1', 10) || 1));
  const jump = (target: number) => '/study/revision/profile?' + new URLSearchParams({ status: validStatus ?? '', system: system ?? '', page: String(target) });
  return (
    <main className="shell bank experience-screen">
      <Link href="/study/revision">Back to Smart Revision</Link>
      <h1>Knowledge profile</h1>
      <form className="filters">
        <label>Learning status<select name="status" defaultValue={validStatus}><option value="">All statuses</option>
          {statuses.map((status) => <option key={status}>{status}</option>)}</select></label>
        <label>Aircraft system<select name="system" defaultValue={system}><option value="">All systems</option>
          {[...systems].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <button className="button">Filter</button>
      </form>
      <p>{matches.length} questions</p>
      <ul className="question-list">{matches.slice((page - 1) * size, page * size).map((question) =>
        <li key={String(question.questionId)} className="experience-card">
          <p className="eyebrow">{[question.system, question.subtopic, question.concept].filter(Boolean).join(' · ')}</p>
          <p>{question.prompt}</p><KnowledgeProfile question={question} />
        </li>)}</ul>
      <nav className="study-links" aria-label="Profile pages">
        {page > 1 && <Link href={jump(page - 1)}>Previous</Link>}
        {page < last && <Link href={jump(page + 1)}>Next</Link>}
      </nav>
    </main>
  );
}
