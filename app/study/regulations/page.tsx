import Link from 'next/link';
import type { CSSProperties } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, CircleX, ClipboardList } from 'lucide-react';
import { database } from '../../../lib/database';
import { learnerEmail } from '../../../lib/study-learner';
import { finalizeExpiredExams } from '../../../lib/exams';
import { maxExamQuestions } from '../../../lib/exam-options';
import { regulationsProgress } from '../../../lib/regulations-progress';
import { StudyFilters } from '../study-options';
import { startStudy } from '../actions';
import { startExam } from '../exam/actions';

export default async function RegulationsStudy({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const db = database();
  const email = await learnerEmail();
  await finalizeExpiredExams(email);
  const [topics, sessions, query, progress, focusRows] = await Promise.all([
    db.subjects.findMany({ where: { aircraft_id: null, questions: { some: { status: 'published', regulations: true } } },
      orderBy: { name: 'asc' }, select: { id: true, name: true,
        _count: { select: { questions: { where: { status: 'published', regulations: true } } } } } }),
    email ? db.study_sessions.findMany({ where: { aircraft_id: null, learners: { email },
      OR: [{ mode: 'exam', exam_papers: { isNot: null } }, { mode: 'study', subjects: { aircraft_id: null } },
        { mode: 'study', study_focus: 'All regulations topics' }] },
      orderBy: { id: 'desc' }, take: 10, select: { id: true, mode: true, study_focus: true, finished_at: true, subjects: { select: { name: true } },
        question_ids: true, _count: { select: { attempts: { where: { is_correct: true, is_retry: false } } } } } }) : [],
    searchParams,
    regulationsProgress(email),
    db.questions.findMany({ where: { regulations: true, status: 'published', subtopic: { not: null } },
      select: { subject_id: true, subtopic: true, regulation_concept: true },
      distinct: ['subject_id', 'subtopic', 'regulation_concept'],
      orderBy: [{ subtopic: 'asc' }, { regulation_concept: 'asc' }] }),
  ]);
  const total = topics.reduce((sum, topic) => sum + topic._count.questions, 0);
  const correct = progress.reduce((sum, topic) => sum + topic.correct, 0);
  const incorrect = progress.reduce((sum, topic) => sum + topic.incorrect, 0);
  const studied = correct + incorrect;
  const complete = total ? Math.round(studied / total * 100) : 0;
  const stats = [
    { label: 'Studied', value: studied, Icon: BookOpen, tone: 'studied' },
    { label: 'Correct', value: correct, Icon: CheckCircle2, tone: 'correct' },
    { label: 'Incorrect', value: incorrect, Icon: CircleX, tone: 'incorrect' },
  ];
  return <main className="shell bank regulations-dashboard">
    <Link href="/study">← Study Mode</Link>
    <h1>Rules &amp; Regulations</h1>
    <section className="panel regulations-progress">
      <header><h2>Your Progress</h2>{total > 0 && <a href="#regulations-details">View details <ArrowRight size={16} aria-hidden="true" /></a>}</header>
      <div className="regulations-metrics">
        <div className="regulations-ring" style={{ '--percent': complete + '%' } as CSSProperties}
          role="img" aria-label={complete + '% complete'}><div><strong>{complete}%</strong><small>Complete</small></div></div>
        <div className="regulations-stats">{stats.map(({ label, value, Icon, tone }) => <div key={label} data-tone={tone}>
          <Icon size={22} aria-hidden="true" /><strong>{value}</strong><small>{label}</small>
        </div>)}</div>
      </div>
    </section>
    {!total && <p>No regulations questions have been published yet.</p>}
    {query.notice && <p className="panel" role="status">{query.notice === 'filter'
      ? 'No questions match those filters.' : 'Choose a question count within the available bank.'}</p>}
    {total > 0 && <>
      <div className="regulations-grid regulations-actions">
        <form action={startStudy} className="panel regulations-study-all">
          <header><span className="regulations-icon"><BookOpen aria-hidden="true" /></span>
            <div><h2>Study All Topics</h2><p>Practice all {total} published questions.</p></div></header>
          <input type="hidden" name="bank" value="regulations" /><input type="hidden" name="scope" value="all" />
          <button className="button">Start Studying <ArrowRight size={18} aria-hidden="true" /></button>
        </form>
        <section className="panel regulations-exam">
          <header><span className="regulations-icon"><ClipboardList aria-hidden="true" /></span>
            <div><h2>Exam Simulation</h2><p>Test your knowledge in a timed exam.</p></div></header>
          <a className="button" href="#regulations-exam">Set Up Exam <ArrowRight size={18} aria-hidden="true" /></a>
        </section>
      </div>
      <div className="regulations-grid">
        <section className="panel">
          <h2>Study by Topic</h2>
          <ul className="regulations-topics">{topics.map(topic => <li key={String(topic.id)}>
            <form action={startStudy}>
              <input type="hidden" name="bank" value="regulations" />
              <input type="hidden" name="shuffleQuestions" value="yes" />
              <button name="subject" value={String(topic.id)}>{topic.name}</button>
              <small>{topic._count.questions} {topic._count.questions === 1 ? 'question' : 'questions'}</small>
            </form>
          </li>)}</ul>
        </section>
        <form action={startStudy} className="panel field-stack" id="regulations-focus">
          <h2>Focus on a Topic</h2>
          <input type="hidden" name="bank" value="regulations" />
          <label>Topic, subtopic or concept<select name="regulationFocus" defaultValue="" required>
            <option value="" disabled>Choose a topic, subtopic or concept</option>
            {topics.map(topic => <optgroup label={topic.name} key={String(topic.id)}>
              <option value={String(topic.id)}>All of {topic.name}</option>
              {[...new Set(focusRows.filter(row => row.subject_id === topic.id).flatMap(row =>
                [row.subtopic, row.regulation_concept && row.subtopic + '\u001f' + row.regulation_concept]).filter(Boolean))].map(focus =>
                <option key={focus} value={topic.id + '\u001f' + focus}>{focus.replace('\u001f', ' / ')}</option>)}
            </optgroup>)}
          </select></label>
          <StudyFilters />
          <button className="button">Start focused session</button>
        </form>
      </div>
      <form className="panel field-stack" id="regulations-exam" action={startExam}>
        <h2>Exam setup</h2>
        <input type="hidden" name="bank" value="regulations" /><input type="hidden" name="type" value="all" />
        <label>Questions<input name="count" type="number" min={1} max={Math.min(total, maxExamQuestions)} defaultValue={Math.min(total, 25)} required /></label>
        <label>Time limit<select name="minutes" defaultValue="30"><option value="15">15 minutes</option><option value="30">30 minutes</option>
          <option value="60">60 minutes</option><option value="0">Untimed</option></select></label>
        <button className="button">Start Exam <ArrowRight size={18} aria-hidden="true" /></button>
      </form>
      <section className="panel" id="regulations-details">
        <h2>Progress by Topic</h2>
        <p>Correct and incorrect counts use your latest scored answer for each question.</p>
        <ul className="regulations-topics">{topics.map(topic => {
          const row = progress.find(item => item.id === topic.id);
          const answered = (row?.correct ?? 0) + (row?.incorrect ?? 0);
          return <li key={String(topic.id)}>
            <strong>{topic.name}</strong><small>{answered} of {topic._count.questions} studied</small>
            <progress value={answered} max={topic._count.questions} aria-label={topic.name + ' coverage'} />
          </li>;
        })}</ul>
      </section>
    </>}
    {sessions.length > 0 && <section className="study-history panel"><h2>Recent regulations sessions</h2>
      <ul className="exam-scores">{sessions.map(session => <li key={String(session.id)}>
        <Link href={'/study/' + (session.mode === 'exam' ? 'exam/' : '') + session.id}>
          {session.finished_at ? 'View' : 'Resume'} {session.subjects?.name ?? session.study_focus ?? 'regulations exam'}
        </Link>
        {session.mode === 'exam' && session.finished_at && <span>{session._count.attempts}/{session.question_ids.length} correct</span>}
      </li>)}</ul>
    </section>}
  </main>;
}
