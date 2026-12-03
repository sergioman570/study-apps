import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { docKind, parseLectures, parseAssignments, parseExam, parseGlossary } from '../lib/subject.mjs';
import { validatePack } from '../lib/validate.mjs';

test('doc kinds from title line', () => {
  assert.equal(docKind('﻿SUBJECT LIBRARY 2 — B-59 — Civics — Drills Part 1'), 'drills');
  assert.equal(docKind('SUBJECT LIBRARY 2 — B-64 — Civics — PLUS: Exam Pack'), 'exam');
  assert.equal(docKind('random'), null);
});

test('lectures: lesson, outline, five-question check', () => {
  const t = `LECTURE 3: TITLE\n====\n1. FULL WRITTEN LESSON\nBody **bold**.\n2. TEACH-IT OUTLINE VERSION\n- One\n- Two\n3. FIVE-QUESTION CHECK (WITH ANSWERS)\nQ1. Why?\nAnswer: Because.\n`;
  const l = parseLectures(t)[3];
  assert.equal(l.body_md, 'Body **bold**.');
  assert.deepEqual(l.outline, ['One', 'Two']);
  assert.deepEqual(l.check, [{ q: 'Why?', a: 'Because.' }]);
});

test('assignments: multi-line questions keep their parts', () => {
  const t = `ASSIGNMENT 2: X (10 QUESTIONS)\nQUESTIONS\n1. Classify:\n   (a) one,\n   (b) two.\n2. Why?\nWORKED ANSWER KEY & EXPLANATIONS (ASSIGNMENT 2)\n1. Answer: (a) A, (b) B.\n2. Answer: So.\n`;
  const a = parseAssignments(t)[2];
  assert.equal(a.length, 2);
  assert.match(a[0].q, /\(b\) two/);
  assert.equal(a[1].key, 'So.');
});

test('glossary with example sentences', () => {
  const g = parseGlossary('PART 1: G\n1. Bylaw: Local rule. Example: The bylaw changed.\nPART 2: NIGHT-BEFORE\n- Tip\n');
  assert.deepEqual(g.glossary[0], { term: 'Bylaw', def: 'Local rule.', example: 'The bylaw changed.' });
  assert.equal(g.cheatSheet_md, '- Tip');
});

test('exam: keys attach to MC, TF and written', () => {
  const t = ['SECTION A: MULTIPLE CHOICE', '1. Q?', 'A) x  B) y', 'SECTION B: TRUE / FALSE', '2. Claim.', 'SECTION C: SHORT ANSWER', '3. Explain. (3 marks)',
    'COMPLETE MARKING SCHEME & ANSWER KEY', 'SECTION A (1 mark):', '1. B', 'SECTION B (1 mark):', '2. False (because)', 'SECTION C (3 marks):', '3. Key (3).', 'SCORE-YOURSELF GUIDE', '- 90%+ great'].join('\n');
  const e = parseExam(t, 'P');
  assert.equal(e.mc[0].answer, 1);
  assert.deepEqual([e.tf[0].answer, e.tf[0].explain], [false, 'because']);
  assert.deepEqual([e.written[0].marks, e.written[0].key], [3, 'Key (3).']);
});

test('every shipped pack passes the release gate', () => {
  const dir = new URL('../../src/content/packs/', import.meta.url);
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const p = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
    assert.deepEqual(validatePack(p, { release: true }), [], f);
  }
});

test('Civics pack matches Grizz QA counts', () => {
  const p = JSON.parse(readFileSync(new URL('../../src/content/packs/SL2-CIVICS-ALL.json', import.meta.url), 'utf8'));
  const items = p.topics.flatMap((t) => t.items);
  const by = (k) => items.filter((i) => i.type === k).length;
  assert.deepEqual([items.length, by('mc'), by('tf'), by('fib'), by('card')], [320, 104, 72, 60, 84]);
  assert.equal(p.topics.reduce((s, t) => s + t.assignment.length, 0), 120);
  assert.equal(p.topics.reduce((s, t) => s + t.check.length, 0), 60);
  assert.deepEqual([p.activities.length, p.games.length, p.extras.glossary.length, p.extras.workedExamples.length], [12, 6, 65, 16]);
  assert.deepEqual([p.extras.exam.mc.length, p.extras.exam.tf.length, p.extras.exam.written.length], [25, 10, 7]);
  assert.equal(p.extras.exam.written.reduce((s, w) => s + w.marks, 0) + 35, 80);
});
