import Link from 'next/link';
import { BookOpen, ChevronRight } from 'lucide-react';
import { selectedAircraft } from '../../../lib/aircraft';
import { parseId } from '../../../lib/atr';
import { bySystem, questionProgress, type QuestionProgress } from '../../../lib/learning-progress';
import { learnerEmail } from '../../../lib/study-learner';
import { startMistakeReview } from '../actions';

type Props = { searchParams: Promise<{ system?: string | string[]; view?: string }> };

export default async function Mistakes({ searchParams }: Props) {
  const filters = await searchParams;
  const requested = parseId(filters.system);
  const [email, aircraft] = await Promise.all([learnerEmail(), selectedAircraft()]);
  const questions = await questionProgress(email, aircraft.id);
  const systems = bySystem(questions);
  const systemId = systems.some((system) => system.id === requested) ? requested : null;
  const recoveredView = filters.view === 'recovered';
  const recurringView = filters.view === 'recurring';
  const view = recoveredView ? 'recovered' : recurringView ? 'recurring' : 'unresolved';
  const history = questions.filter((question) => question.recovery.misses > 0 && (systemId === null || question.subjectId === systemId));
  const unresolved = history.filter((question) => question.recovery.unresolved);
  const recurring = unresolved.filter((question) => question.recovery.recurring).length;
  const shown = history.filter((question) => question.recovery.unresolved !== recoveredView && (!recurringView || question.recovery.recurring));
  const systemRows = systems.map((system) => ({ ...system, count: shown.filter((question) => question.subjectId === system.id).length }))
    .filter((system) => system.count).sort((a, b) => b.count - a.count);
  const filterLink = (status: string) => '/study/mistakes?view=' + status + (systemId ? '&system=' + systemId : '');
  const groups = new Map<string, QuestionProgress[]>();
  for (const question of shown) {
    const key = `${question.subjectId}:${question.conceptId ?? 'unclassified'}`;
    const group = groups.get(key) ?? [];
    group.push(question);
    groups.set(key, group);
  }
  const ordered = [...groups].sort(([, a], [, b]) =>
    Number(b.some(({ recovery }) => recovery.recurring)) - Number(a.some(({ recovery }) => recovery.recurring)));

  return (
    <main className="shell bank experience-screen">
      <p className="eyebrow">{aircraft.name}</p>
      <h1>Mistake library</h1>
      <div className="mistake-stats">
        {([['unresolved', 'Unresolved', unresolved.length], ['recurring', 'Recurring', recurring], ['recovered', 'Recovered', history.length - unresolved.length]] as const)
          .map(([status, label, count]) => <Link href={filterLink(status)} aria-current={view === status ? 'page' : undefined} key={status}>
            <strong>{count}</strong><span>{label}</span>
          </Link>)}
      </div>
      <nav className="study-links" aria-label="Study tools">
        <Link href="/study">Study Mode</Link>
        <Link href="/study/progress">Progress</Link>
      </nav>
      {systems.length > 0 && (
        <form className="filters">
          <label>Aircraft system
            <select name="system" defaultValue={systemId?.toString() ?? ''}>
              <option value="">All systems</option>
              {systems.map((system) => <option key={String(system.id)} value={String(system.id)}>{system.name}</option>)}
            </select>
          </label>
          <label>Recovery status
            <select name="view" defaultValue={view}>
              <option value="unresolved">Needs practice</option>
              <option value="recurring">Recurring</option>
              <option value="recovered">Recovered</option>
            </select>
          </label>
          <button className="button" type="submit">Filter</button>
        </form>
      )}
      {systemId === null && systemRows.length > 0 ? <ul className="system-rows">
        {systemRows.map((system) => <li key={String(system.id)}>
          <Link className="mistake-row" href={'/study/mistakes?view=' + view + '&system=' + system.id}>
            <BookOpen size={20} aria-hidden="true" /><span>{system.name}</span><strong>{system.count}</strong><ChevronRight size={18} aria-hidden="true" />
          </Link>
        </li>)}
      </ul> : ordered.length ? (
        <ul className="question-list">
          {ordered.map(([key, group]) => (
            <li className="panel" key={key}>
              <p className="eyebrow">{group[0].system}{group[0].subtopic && group[0].concept ? ` · ${group[0].subtopic}` : ''}</p>
              <h2>{group[0].concept ?? 'Unclassified mistakes'}</h2>
              <ul className="missed-list">
                {group.map(({ questionId, prompt, recovery }) => (
                  <li key={String(questionId)}>
                    {prompt}
                    <small className="recovery-detail">
                      {recovery.recurring ? 'Recurring · ' : ''}{recovery.misses} {recovery.misses === 1 ? 'miss' : 'misses'}
                      {' · '}{Math.min(recovery.correctSinceLastMiss, recovery.required)}/{recovery.required} correct since last miss
                    </small>
                  </li>
                ))}
              </ul>
              {!recoveredView && (
                <form action={startMistakeReview}>
                  <input type="hidden" name="subject" value={String(group[0].subjectId)} />
                  <input type="hidden" name="recurring" value={recurringView ? 'yes' : ''} />
                  <input type="hidden" name="concept" value={group[0].conceptId?.toString() ?? 'unclassified'} />
                  <button className="button" type="submit">Retry {group.length} {group.length === 1 ? 'question' : 'questions'}</button>
                </form>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p>{recoveredView ? 'No recovered mistakes in this selection.' : 'No mistakes need practice in this selection.'}</p>
      )}
    </main>
  );
}
