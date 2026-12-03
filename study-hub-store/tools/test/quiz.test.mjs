import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkFib, shuffledOptions, normalizeAnswer as appNorm } from '../../src/lib/quiz.ts';
import { normalizeAnswer as toolNorm } from '../lib/validate.mjs';

test('fill-in-the-blank accepts any listed answer, ignoring case/accents/punctuation', () => {
  const item = { id: 'x', type: 'fib', difficulty: 'starter', q: '', accept: ['fair', 'free'] };
  assert.ok(checkFib(item, ' Free.'));
  assert.ok(checkFib(item, 'FAIR'));
  assert.ok(!checkFib(item, 'open'));
  assert.ok(!checkFib(item, '   '));
});

test('shuffled options keep the right answer', () => {
  for (let k = 0; k < 50; k++) {
    const { options, answer } = shuffledOptions(['a', 'b', 'c', 'd'], 2);
    assert.equal(options[answer], 'c');
    assert.deepEqual([...options].sort(), ['a', 'b', 'c', 'd']);
  }
});

test('app and build tool normalise answers the same way', () => {
  for (const s of ['Équalisation!', ' 10th ', 'British North-America']) assert.equal(appNorm(s), toolNorm(s));
});
