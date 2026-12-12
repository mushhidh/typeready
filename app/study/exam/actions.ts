'use server';

import { examTypes, maxExamQuestions, passingScores } from '../../../lib/exam-options';
import { shuffle, validResponseTime } from '../../../lib/study-experience';
import { questionProgress } from '../../../lib/learning-progress';
import { studyPriority } from '../../../lib/study-priority';
import { notFound, redirect } from 'next/navigation';
import { selectedAircraft } from '../../../lib/aircraft';
import { parseId } from '../../../lib/atr';
import { database } from '../../../lib/database';
import { examExpired, examTimeLimits, finalizeExpiredExams, finishLockedExam, lockExam } from '../../../lib/exams';
import { gradeOptions, validOptions } from '../../../lib/question-bank';
import { questionContent, storedContent } from '../../../lib/question-content';
import { learnerEmail, studyLearner } from '../../../lib/study-learner';

const examHome = '/study/exam';
const examPath = (id: bigint) => `${examHome}/${id}`;

export async function startExam(form: FormData) {
  const regulations = form.get('bank') === 'regulations';
  const home = regulations ? '/study/regulations' : examHome;
  const subjects = [...new Set(form.getAll('subject').map(parseId).filter((id) => id !== null))];
  const count = Number(form.get('count'));
  const minutes = Number(form.get('minutes'));
  const type = form.get('type') ?? 'selected';
  const passing = Number(form.get('passing') ?? 80);
  if ((regulations && type !== 'all') || !examTypes.some((option) => option.id === type) || (type === 'selected' && !subjects.length)
      || !Number.isInteger(count) || count < 1 || count > maxExamQuestions
      || form.get('minutes') === null || !examTimeLimits.includes(minutes) || !passingScores.includes(passing)) {
    redirect(`${home}?notice=invalid`);
  }

  const db = database();
  const aircraft = regulations ? null : await selectedAircraft();
  const available = aircraft ? await db.question_applicability.findMany({
    where: { aircraft_id: aircraft.id, subject_id: type === 'selected' ? { in: subjects } : undefined, questions: { status: 'published' } },
    include: {
      subjects: { select: { name: true } },
      questions: { include: { answer_options: { orderBy: { id: 'asc' } } } },
    },
  }) : (await db.questions.findMany({
    where: { regulations: true, status: 'published' },
    include: { subjects: { select: { name: true } }, answer_options: { orderBy: { id: 'asc' } } },
  })).map(questions => ({ question_id: questions.id, subject_id: questions.subject_id, subjects: questions.subjects, questions }));
  const email = await learnerEmail();
  const history = aircraft && (type === 'weak' || type === 'incorrect') ? await questionProgress(email, aircraft.id) : [];
  const progress = new Map(history.map((question) => [question.questionId, question]));
  const eligible = available.filter(({ questions }) => validOptions(questions.question_type, questionContent(questions).options))
    .filter(({ question_id }) => {
      if (type !== 'weak' && type !== 'incorrect') return true;
      const entry = progress.get(question_id);
      return entry && (type === 'weak' ? studyPriority(entry) >= 34 : entry.misses > 0);
    });
  if (eligible.length < count) redirect(`${home}?notice=short`);
  shuffle(eligible);
  if (type === 'interview') eligible.sort((a, b) => (b.questions.difficulty ?? 0) - (a.questions.difficulty ?? 0));
  if (type === 'weak') eligible.sort((a, b) => studyPriority(progress.get(b.question_id)!) - studyPriority(progress.get(a.question_id)!));
  if (type === 'recurrent') {
    const seen = new Map<bigint, number>();
    const balanced = eligible.map((entry) => {
      const rank = seen.get(entry.subject_id) ?? 0;
      seen.set(entry.subject_id, rank + 1);
      return { entry, rank };
    });
    eligible.splice(0, eligible.length, ...balanced.sort((a, b) => a.rank - b.rank).map(({ entry }) => entry));
  }
  const selected = eligible.slice(0, count);
  const learner = await studyLearner();
  await finalizeExpiredExams(learner.email);

  const id = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM learners WHERE id = ${learner.id} FOR UPDATE`;
    const existing = await tx.study_sessions.findFirst({
      where: { learner_id: learner.id, mode: 'exam', finished_at: null, aircraft_id: regulations ? null : { not: null }, exam_papers: { isNot: null } },
      select: { id: true },
    });
    if (existing) return existing.id;
    const session = await tx.study_sessions.create({
      data: { learner_id: learner.id, aircraft_id: aircraft?.id ?? null, mode: 'exam', question_ids: selected.map(({ question_id }) => question_id) },
      select: { id: true },
    });
    await tx.$executeRaw`
      INSERT INTO exam_papers (session_id, deadline_at, passing_score)
      VALUES (${session.id}, CASE WHEN ${minutes}::int > 0 THEN clock_timestamp() + make_interval(mins => ${minutes}::int) END, ${passing})
    `;
    await tx.exam_items.createMany({
      data: selected.map((entry, position) => ({
        session_id: session.id, question_id: entry.question_id, position: position + 1,
        system_name: entry.subjects.name, content: questionContent(entry.questions),
      })),
    });
    return session.id;
  });
  redirect(examPath(id));
}

export async function saveExamAnswer(form: FormData) {
  const email = await learnerEmail();
  const id = parseId(form.get('exam'));
  const position = Number(form.get('position'));
  if (!email || id === null || !Number.isInteger(position) || position < 1 || position > maxExamQuestions) notFound();
  const intent = form.get('intent');
  const rawOptions = form.getAll('option').map(parseId);
  const selectedOptions = rawOptions.filter((value): value is bigint => value !== null);
  const option = selectedOptions[0] ?? null;
  const result = await database().$transaction(async (tx) => {
    const session = await lockExam(tx, id, email);
    if (!session) return null;
    if (session.finished) return 1;
    if (await examExpired(tx, id)) {
      await finishLockedExam(tx, id, session.learner_id);
      return 1;
    }
    const item = await tx.exam_items.findUnique({ where: { session_id_position: { session_id: id, position } } });
    const snapshot = storedContent(item?.content);
    if (!item || !snapshot || rawOptions.length !== selectedOptions.length
        || option !== null && (snapshot.type !== 'multiple' && selectedOptions.length !== 1
          || gradeOptions(snapshot.options, selectedOptions.map(String)) === null)) return position;
    await tx.exam_items.update({
      where: { session_id_position: { session_id: id, position } },
      data: {
      option_id: intent === 'clear' ? null : option,
      selected_options: intent === 'clear' ? [] : selectedOptions,
      flagged: form.get('flagged') === 'yes',
      confidence: null,
      response_ms: intent === 'clear' || option === null ? null
        : item.option_id === option && item.response_ms !== null ? item.response_ms : validResponseTime(form.get('shownAt')),
    },
    });
    if (intent !== 'next') return position;
    const total = await tx.exam_items.count({ where: { session_id: id } });
    return Math.min(total, position + 1);
  }, { timeout: 15000 });
  if (result === null) notFound();
  redirect(`${examPath(id)}?question=${result}`);
}

export async function submitExam(form: FormData) {
  const email = await learnerEmail();
  const id = parseId(form.get('exam'));
  if (!email || id === null) notFound();
  if (form.get('confirm') !== 'yes') redirect(examPath(id));
  const exists = await database().$transaction(async (tx) => {
    const session = await lockExam(tx, id, email);
    if (!session) return false;
    if (!session.finished) await finishLockedExam(tx, id, session.learner_id);
    return true;
  }, { timeout: 15000 });
  if (!exists) notFound();
  redirect(examPath(id));
}
