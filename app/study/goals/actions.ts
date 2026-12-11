'use server';

import { redirect } from 'next/navigation';
import { database } from '../../../lib/database';
import { selectedAircraft } from '../../../lib/aircraft';
import { studyLearner } from '../../../lib/study-learner';
import { goalPurposes, todayInKarachi } from '../../../lib/study-tools';

export async function saveGoal(form: FormData) {
  const purpose = String(form.get('purpose'));
  const date = String(form.get('date'));
  const daily = Number(form.get('daily'));
  const target = new Date(date + 'T00:00:00Z');
  if (!goalPurposes.includes(purpose) || !/^\d{4}-\d{2}-\d{2}$/.test(date)
      || Number.isNaN(target.getTime()) || target.toISOString().slice(0, 10) !== date
      || date < todayInKarachi() || !Number.isInteger(daily) || daily < 1 || daily > 100) {
    redirect('/study/goals?status=invalid');
  }
  const aircraft = await selectedAircraft();
  const learner = await studyLearner();
  await database().$executeRaw`
    INSERT INTO study_goals (learner_id, aircraft_id, purpose, target_on, daily_target)
    VALUES (${learner.id}, ${aircraft.id}, ${purpose}, ${date}::date, ${daily})
    ON CONFLICT (learner_id, aircraft_id) DO UPDATE
    SET purpose = excluded.purpose, target_on = excluded.target_on, daily_target = excluded.daily_target
  `;
  redirect('/study/goals?status=saved');
}
