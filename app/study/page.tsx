import Link from 'next/link';
import { connection } from 'next/server';
import { selectedAircraft } from '../../lib/aircraft';
import { database } from '../../lib/database';
import { learnerEmail } from '../../lib/study-learner';
import { startStudy } from './actions';

export default async function Study({ searchParams }: { searchParams: Promise<{ focus?: string; notice?: string; system?: string }> }) {
  await connection();
  const email = await learnerEmail();
  const aircraft = await selectedAircraft();
  const db = database();
  const [systems, sessions, topics, filters] = await Promise.all([
    db.subjects.findMany({
      where: { aircraft_id: aircraft.id, question_applicability: { some: { questions: { status: 'published' } } } },
      select: { id: true, name: true, _count: { select: { question_applicability: { where: { questions: { status: 'published' } } } } } },
      orderBy: { name: 'asc' },
    }),
    email ? db.study_sessions.findMany({
      where: { mode: { in: ['study', 'revision'] }, learners: { email }, aircraft_id: aircraft.id },
      select: { id: true, mode: true, revision_kind: true, study_focus: true, finished_at: true, question_ids: true, subjects: { select: { name: true } }, _count: { select: { attempts: { where: { is_retry: false } } } } },
      orderBy: { started_at: 'desc' },
      take: 5,
    }) : [],
    db.subject_subtopics.findMany({
      where: { subjects: { aircraft_id: aircraft.id }, question_applicability: { some: { questions: { status: 'published' } } } },
      select: {
        id: true, name: true, subject_id: true,
        _count: { select: { question_applicability: { where: { questions: { status: 'published' } } } } },
        knowledge_concepts: {
          where: { question_applicability: { some: { questions: { status: 'published' } } } },
          select: { id: true, name: true, _count: { select: { question_applicability: { where: { questions: { status: 'published' } } } } } },
          orderBy: { name: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    }),
    searchParams,
  ]);
  const focusGroups = systems.map((system) => ({ ...system, topics: topics.filter((topic) => topic.subject_id === system.id) }))
    .filter((system) => system.topics.length > 0);
  const selectedFocus = topics.some((topic) =>
    filters.focus === `subtopic:${topic.id}` || topic.knowledge_concepts.some((concept) => filters.focus === `concept:${concept.id}`))
    ? filters.focus : '';

  return (
    <main className="shell bank">
      <p className="eyebrow">{aircraft.name}</p>
      <h1>Study Mode</h1>
      <nav className="study-links" aria-label="Study tools">
        <Link href="/study/progress">Progress</Link>
        <Link href="/study/goals">Study goals</Link>
        <Link href="/study/systems">Explore systems</Link>
        <Link href="/study/tutor">Aircraft Tutor</Link>
        <Link href="/study/flashcards">Flashcards</Link>
        <Link href="/study/mistakes">Mistake Lab</Link>
        <Link href="/study/revision">Smart Revision</Link>
        <Link href="/questions">Question bank</Link>
        <Link href="/study/documents">Manuals</Link>
        <Link href="/study/aircraft">Change aircraft</Link>
      </nav>
      {filters.notice === 'filter' && <p className="panel" role="alert">There are no published questions for that selection on this aircraft.</p>}
      {systems.length ? (
        <form action={startStudy} className="panel study-picker">
          <label htmlFor="study-system">Aircraft system</label>
          <select name="subject" id="study-system" required defaultValue={systems.some((system) => String(system.id) === filters.system) ? filters.system : undefined}>
            {systems.map((system) => (
              <option key={String(system.id)} value={String(system.id)}>{system.name} · {system._count.question_applicability} questions</option>
            ))}
          </select>
          <StudyFilters />
          <button className="button" type="submit">Start session</button>
        </form>
      ) : (
        <p className="panel">Publish questions from the <Link href="/questions">question bank</Link> to start studying.</p>
      )}
      {focusGroups.length > 0 && (
        <section className="study-history">
          <h2>Focus on a topic</h2>
          <form className="panel study-picker" action={startStudy}>
            <label htmlFor="study-focus">Subtopic or concept</label>
            <select id="study-focus" name="focus" required defaultValue={selectedFocus}>
              <option value="" disabled>Choose a subtopic or concept</option>
              {focusGroups.map((system) => (
                <optgroup label={system.name} key={String(system.id)}>
                  {system.topics.flatMap((topic) => [
                    <option key={`subtopic:${topic.id}`} value={`subtopic:${topic.id}`}>{topic.name} · {topic._count.question_applicability} questions</option>,
                    ...topic.knowledge_concepts.map((concept) => (
                      <option key={`concept:${concept.id}`} value={`concept:${concept.id}`}>{topic.name} / {concept.name} · {concept._count.question_applicability} questions</option>
                    )),
                  ])}
                </optgroup>
              ))}
            </select>
            <StudyFilters />
            <button className="button">Start focused session</button>
          </form>
        </section>
      )}
      {sessions.length > 0 && (
        <section className="study-history">
          <h2>Recent sessions</h2>
          <ul className="question-list">
            {sessions.map((session) => (
              <li className="panel history-row" key={String(session.id)}>
                <span><strong>{session.subjects?.name ?? aircraft.name}</strong> · {session.study_focus ? `${session.study_focus} · ` : session.revision_kind === 'smart' ? 'Smart Revision · ' : session.mode === 'revision' ? 'Mistake review · ' : ''}{session._count.attempts}/{session.question_ids.length} answered</span>
                <Link href={`/study/${session.id}`}>{session.finished_at ? 'View results' : 'Resume'}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

function StudyFilters() {
  return (
    <div className="field-stack">
      <label>Question filter<select name="filter">
        <option value="all">All questions</option>
        <option value="unanswered">Unanswered only</option>
        <option value="incorrect">Previously incorrect</option>
        <option value="bookmarked">Bookmarked</option>
      </select></label>
      <label>Difficulty<select name="difficulty">
        <option value="">Any difficulty</option><option value="unrated">Unrated only</option>
        <option value="1">Level 1 · Easy</option><option value="2">Level 2 · Easy</option>
        <option value="3">Level 3 · Medium</option>
        <option value="4">Level 4 · Hard</option><option value="5">Level 5 · Hard</option>
      </select></label>
      <label className="inline-choice"><input type="checkbox" name="shuffleQuestions" value="yes" /> Shuffle questions</label>
      <label className="inline-choice"><input type="checkbox" name="shuffleAnswers" value="yes" /> Shuffle answer choices</label>
    </div>
  );
}
