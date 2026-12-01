import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { convertDrills, splitAccepted, parseOptions, parseTF, unescapeDoc } from '../lib/convert.mjs';
import { validatePack, normalizeAnswer } from '../lib/validate.mjs';

const doc = readFileSync(new URL('../fixtures/SL2-B-59-civics-drills-t1-t2.txt', import.meta.url), 'utf8');

test('unescapes Drive markdown', () => {
  assert.equal(unescapeDoc('1\\. \\[MC\\] a \\_\\_ b'), '1. [MC] a __ b');
});

test('accepted answers split', () => {
  assert.deepEqual(splitAccepted('fair (or free)'), ['fair', 'free']);
  assert.deepEqual(splitAccepted('Tenth (10th)'), ['Tenth', '10th']);
  assert.deepEqual(splitAccepted('constitutional'), ['constitutional']);
});

test('true/false with reason', () => {
  assert.deepEqual(parseTF('False (reasonable democratic limits apply).'), { value: false, explain: 'reasonable democratic limits apply' });
  assert.deepEqual(parseTF('True'), { value: true, explain: undefined });
});

test('options parse', () => {
  assert.deepEqual(parseOptions('A) one two  B) three  C) four (x)  D) five'), ['one two', 'three', 'four (x)', 'five']);
});

test('converts all 54 fixture items across 2 topics', () => {
  const { topics, report } = convertDrills(doc, { packId: 'SL2-CIVICS-SAMPLE' });
  assert.equal(topics.length, 2);
  assert.equal(topics[0].items.length, 27);
  assert.equal(topics[1].items.length, 27);
  assert.deepEqual(report.unparsed, []);
  const i1 = topics[0].items[0];
  assert.equal(i1.type, 'mc');
  assert.equal(i1.answer, 1);
  assert.equal(i1.options.length, 4);
  const i15 = topics[0].items.find((i) => i.n === 15);
  assert.deepEqual(i15.accept, ['fair', 'free']);
  assert.equal(report.multiAnswer.length, 2); // #15 and #23
  const i29 = topics[1].items.find((i) => i.n === 29);
  assert.equal(i29.answer, false);
});

test('validator: sample passes dev, fails release', () => {
  const { topics } = convertDrills(doc, { packId: 'SL2-CIVICS-SAMPLE' });
  const pack = {
    packId: 'SL2-CIVICS-SAMPLE', schema: 1, subject: 'Civics', family: 'Social Sciences', level: 'college',
    version: '0.1.0', qa: { status: 'SAMPLE' }, sources: [{ title: 'x', licence: 'CC BY 4.0' }], topics,
  };
  assert.deepEqual(validatePack(pack), []);
  assert.ok(validatePack(pack, { release: true }).some((e) => e.includes('only CLEARED')));
});

test('validator catches CHECK, bad answer, duplicates', () => {
  const pack = {
    packId: 'SL1-MATH-HS', schema: 1, subject: 'Math', family: 'Mathematics', level: 'highschool', version: '1',
    qa: { status: 'CLEARED' }, sources: [{ title: 's', licence: 'original' }],
    topics: [{ id: 't1', title: 'T', items: [
      { id: 'a', type: 'mc', difficulty: 'starter', q: 'q CHECK', options: ['x', 'y'], answer: 5 },
      { id: 'a', type: 'fib', difficulty: 'exam', q: 'q', accept: [] },
    ] }],
  };
  const e = validatePack(pack, { release: true }).join('\n');
  assert.match(e, /unresolved CHECK/);
  assert.match(e, /out of range/);
  assert.match(e, /duplicate item id/);
});

test('answer normalising', () => {
  assert.equal(normalizeAnswer('  Équalisation! '), 'equalisation');
  assert.equal(normalizeAnswer('10th'), '10th');
});
