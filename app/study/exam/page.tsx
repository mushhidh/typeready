import Link from 'next/link';
import { selectedAircraft } from '../../../lib/aircraft';
import { database } from '../../../lib/database';
import { finalizeExpiredExams } from '../../../lib/exams';
import { learnerEmail } from '../../../lib/study-learner';
import ExamBuilder from './exam-builder';
import { questionProgress } from '../../../lib/learning-progress';
import { validOptions } from '../../../lib/question-bank';
import { studyPriority } from '../../../lib/study-priority';

const notices: Record<string, string> = {
  invalid: 'Check the exam type, selected systems, question count, time limit and passing score.',
  short: 'There are fewer eligible questions than requested. Reduce the count or change the exam type.',
};

export default async function ExamSetup({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const [email, aircraft] = await Promise.all([learnerEmail(), selectedAircraft()]);
  await finalizeExpiredExams(email);
  const db = database();
  const [systems, exams, progress] = await Promise.all([
    db.subjects.findMany({
      where: { aircraft_id: aircraft.id, question_applicability: { some: { questions: { status: 'published' } } } },
      select: { id: true, name: true, question_applicability: {
        where: { questions: { status: 'published' } },
        select: { question_id: true, questions: { select: { question_type: true, answer_options: { select: { is_correct: true, answer_text: true }, orderBy: { id: 'asc' } } } } },
      } },
      orderBy: { name: 'asc' },
    }),
    email ? db.study_sessions.findMany({
      where: { mode: 'exam', learners: { email }, exam_papers: { isNot: null }, aircraft_id: { not: null },
        OR: [{ aircraft_id: aircraft.id }, { finished_at: null }] },
      select: { id: true, finished_at: true, question_ids: true, aircraft_types: { select: { name: true } } }, orderBy: { id: 'desc' }, take: 8,
    }) : [],
    questionProgress(email, aircraft.id),
  ]);
  const { notice } = await searchParams;
  const active = exams.find((exam) => !exam.finished_at);
  const eligibleIds = new Set<bigint>();
  const choices = systems.map(({ id, name, question_applicability }) => {
    const eligible = question_applicability.filter(({ questions }) => validOptions(questions.question_type,
      questions.answer_options.map((option) => ({ text: option.answer_text, correct: option.is_correct }))));
    eligible.forEach(({ question_id }) => eligibleIds.add(question_id));
    return { id: String(id), name, count: eligible.length };
  }).filter((system) => system.count > 0);
  const eligibleProgress = progress.filter((question) => eligibleIds.has(question.questionId));

  return (
    <main className="shell bank experience-screen">
      <p className="eyebrow">{aircraft.name}</p>
      <h1>Create examination</h1>
      {notice && Object.hasOwn(notices, notice) && <p role="alert" className="panel">{notices[notice]}</p>}
      {active ? (
        <Link className="button" href={`/study/exam/${active.id}`}>Resume active exam{active.aircraft_types ? ` · ${active.aircraft_types.name}` : ''}</Link>
      ) : choices.length ? (
        <ExamBuilder systems={choices}
          weakCount={eligibleProgress.filter((question) => studyPriority(question) >= 34).length}
          incorrectCount={eligibleProgress.filter((question) => question.misses > 0).length} />
      ) : (
        <p className="panel">Publish questions from the <Link href="/questions">question bank</Link> to start an exam.</p>
      )}
      {exams.some((exam) => exam.finished_at) && (
        <section className="study-history">
          <h2>Recent exams</h2>
          <ul className="question-list">
            {exams.filter((exam) => exam.finished_at).map((exam) => (
              <li className="panel history-row" key={String(exam.id)}>
                <span>{exam.question_ids.length} questions</span>
                <Link href={`/study/exam/${exam.id}`}>View results</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
