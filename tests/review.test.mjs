import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mistakeRecovery } from '../lib/recovery.ts';
import { revisionPlan } from '../lib/revision.ts';

test('one-off misses clear with one correct answer', () => {
  assert.equal(mistakeRecovery(0, 0).unresolved, false);
  assert.equal(mistakeRecovery(1, 0).unresolved, true);
  assert.equal(mistakeRecovery(1, 1).unresolved, false);
});

test('recurring misses need two consecutive correct answers after the latest miss', () => {
  assert.equal(mistakeRecovery(2, 1).unresolved, true);
  assert.equal(mistakeRecovery(2, 2).unresolved, false);
  assert.deepEqual(mistakeRecovery(3, 0), {
    misses: 3, correctSinceLastMiss: 0, required: 2, recurring: true, unresolved: true,
  });
});

function question(id, conceptId, overrides = {}) {
  return {
    questionId: BigInt(id), subjectId: 1n, system: 'Example system', conceptId,
    firstCorrect: null, due: false, dueAt: null, recovery: mistakeRecovery(0, 0),
    ...overrides,
  };
}

test('revision prioritizes weak concepts, keeps due questions first, and draws one related item per concept', () => {
  const old = new Date('2026-01-01T00:00:00Z');
  const recent = new Date('2026-01-02T00:00:00Z');
  const plan = revisionPlan([
    question(1, 2n, { firstCorrect: true, due: true, dueAt: old }),
    question(2, 3n, { firstCorrect: false, due: true, dueAt: recent, recovery: mistakeRecovery(2, 1) }),
    question(3, 3n),
    question(4, 3n),
    question(5, 2n),
    question(6, 3n, { firstCorrect: true, dueAt: recent }),
  ]);
  assert.equal(plan.due, 2);
  assert.equal(plan.scheduled, 1);
  assert.equal(plan.groups[0].related, 1);
  assert.deepEqual(plan.groups[0].questions.map(({ questionId }) => questionId), [2n, 1n, 3n]);
});

test('a full revision session leaves room only for due questions', () => {
  const due = Array.from({ length: 21 }, (_, index) =>
    question(index + 1, 3n, { due: true, firstCorrect: false, recovery: mistakeRecovery(1, 0) }));
  const plan = revisionPlan([...due, question(100, 3n)]);
  assert.equal(plan.due, 21);
  assert.equal(plan.groups[0].questions.length, 20);
  assert.equal(plan.groups[0].related, 0);
});
