import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pdfPage, pdfRange } from '../lib/document-format.ts';

test('a document link uses a physical one-based PDF page within the approved revision', () => {
  assert.equal(pdfPage('1', 3), 1);
  assert.equal(pdfPage('3', 3), 3);
  for (const invalid of ['0', '4', '-1', '2.5', '02', 'two']) assert.equal(pdfPage(invalid, 3), null);
});

test('the PDF endpoint resolves full, bounded, open-ended and suffix requests', () => {
  assert.deepEqual(pdfRange(null, 20), { from: 0, to: 19, partial: false });
  assert.deepEqual(pdfRange('bytes=5-8', 20), { from: 5, to: 8, partial: true });
  assert.deepEqual(pdfRange('bytes=15-', 20), { from: 15, to: 19, partial: true });
  assert.deepEqual(pdfRange('bytes=-5', 20), { from: 15, to: 19, partial: true });
  assert.deepEqual(pdfRange('bytes=18-99', 20), { from: 18, to: 19, partial: true });
});

test('out-of-bounds or unsupported PDF ranges are unsatisfiable', () => {
  for (const invalid of ['bytes=20-', 'bytes=8-5', 'bytes=-0', 'bytes=0-2,5-8', 'pages=1-2']) {
    assert.equal(pdfRange(invalid, 20), null);
  }
});
