import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseBank } from '../lib/prepware-format.mjs';

const record = (number, qid, answer = 'Correct choice') => `
QUESTION ${number} | QID:${qid} | SYSTEM: Electrical
QUESTION: Preserve this question?
A. Correct choice
B. Second choice
C. Third choice
D. Fourth choice
CORRECT ANSWER: ${answer}
EXPLANATION: Original explanation.
FCOM REFERENCE: Original reference.
`.trim();

test('a trusted-format import retains QID, wording and references', () => {
  assert.deepEqual(parseBank(record(1, '12345', 'correct choice')), [{
    qid: '12345',
    system: 'Electrical',
    prompt: 'Preserve this question?',
    explanation: 'Original explanation.',
    reference: 'Original reference.',
    options: ['Correct choice', 'Second choice', 'Third choice', 'Fourth choice'],
    correct: 0,
  }]);
});

test('the importer rejects a duplicate QID before database writes', () => {
  assert.throws(() => parseBank(`${record(1, '12345')}\n=====\n${record(2, '12345')}`), /duplicate QID/);
});

test('the importer rejects a key that does not identify a choice', () => {
  assert.throws(() => parseBank(record(1, '12345', 'Missing choice')), /correct answer must identify/);
});
