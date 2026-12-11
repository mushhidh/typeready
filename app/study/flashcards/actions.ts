'use server';

import { redirect } from 'next/navigation';
import { database } from '../../../lib/database';
import { selectedAircraft } from '../../../lib/aircraft';
import { studyLearner } from '../../../lib/study-learner';
import { formId } from '../../../lib/study-tools';

export async function reviewCard(form: FormData) {
  const id = formId(form.get('question'));
  const rating = form.get('rating');
  const filter = new URLSearchParams();
  for (const key of ['system', 'concept']) {
    const value = formId(form.get(key));
    if (value) filter.set(key, String(value));
  }
  if (form.get('saved') === 'yes') filter.set('saved', 'yes');
  const url = '/study/flashcards' + (filter.size ? '?' + filter : '');
  if (!id || !['1', '2', '3', 'bookmark', 'unbookmark'].includes(String(rating))) redirect(url);

  const aircraft = await selectedAircraft();
  const db = database();
  const card = await db.question_applicability.findFirst({
    where: { aircraft_id: aircraft.id, question_id: id, questions: { status: 'published' } },
    select: { question_id: true },
  });
  if (!card) redirect(url);
  const learner = await studyLearner();

  if (rating === 'bookmark' || rating === 'unbookmark') {
    await db.$executeRaw`
      INSERT INTO flashcard_reviews (learner_id, question_id, aircraft_id, bookmarked)
      VALUES (${learner.id}, ${id}, ${aircraft.id}, ${rating === 'bookmark'})
      ON CONFLICT (learner_id, question_id, aircraft_id)
      DO UPDATE SET bookmarked = excluded.bookmarked
    `;
  } else {
    const days = [0, 0, 1, 4][Number(rating)];
    const minutes = days ? days * 1440 : 10;
    await db.$executeRaw`
      INSERT INTO flashcard_reviews (learner_id, question_id, aircraft_id, confidence, due_at)
      VALUES (${learner.id}, ${id}, ${aircraft.id}, ${Number(rating)}, now() + make_interval(mins => ${minutes}::int))
      ON CONFLICT (learner_id, question_id, aircraft_id)
      DO UPDATE SET confidence = excluded.confidence, due_at = excluded.due_at
    `;
  }
  redirect(url);
}
