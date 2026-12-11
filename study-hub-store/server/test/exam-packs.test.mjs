import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDb } from './d1.mjs';
import { appLessonId, convertExamPacks, examSql } from '../gen-exam-packs.mjs';

// Synthetic packs only (course TST-style content under a real course code's slot).
const q = (n, extra = {}) => ({ prompt: `Synthetic question ${n} 🟦`, choices: ['alpha', 'beta', 'gamma'], answer: 1, why: `because ${n}`, ...extra });
const set = (role, id, version) => ({ status: 'DRAFT', subject: 'Linux', audience: 'college', cards: [], extra_items: [],
  quiz_set: { set_id: 'tst-quiz1', set_title: 'TST Quiz 1', role, version, question_count: 2, real_lesson_id: 'les-tst-real', help_lesson_id: 'les-tst-help', mock_lesson_ids: ['les-tst-mock-v2', 'les-tst-mock-v3'] } });
const L = (id, title, ace_lab, items) => ({ lesson_id: id, title, content: `# ${title}\nSynthetic body.`, sources: [{ title: 'Synthetic', url: 'https://example.com' }], drill: { kind: 'quiz', items }, ace_lab });

const packs = [
  { format: 'habitat.curriculum/1', pack_id: 'ACE-CST8207-MOCKQUIZ-DEC26', lessons: [
    L('les-tst-mock-v2', 'TST Quiz 1 — Mock 2', set('mock', 'm2', 2), [q(1, { from_q: 1, lesson_id: 'les-tst-final-001' })]),
    L('les-tst-mock-v3', 'TST Quiz 1 — Mock 3', set('mock', 'm3', 3), [q(2, { from_q: 2 })]),
  ] },
  { format: 'habitat.curriculum/1', pack_id: 'ACE-CST8207-REALQUIZ-DEC26', lessons: [L('les-tst-real', 'TST Quiz 1 — REAL', set('real'), [q(1, { qnum: 1 }), q(2, { qnum: 2 })])] },
  { format: 'habitat.curriculum/1', pack_id: 'ACE-CST8207-HELPQUIZ-DEC26', lessons: [L('les-tst-help', 'TST Quiz 1 — HELP', set('help'), [
    q(1, { qnum: 1, hint: 'h', help_markdown: '**What you need to know:** x', help: { wrong: { alpha: 'nope' }, lesson_id: 'les-tst-final-001' } }),
  ])] },
  { format: 'habitat.curriculum/1', pack_id: 'ACE-CST8207-FINAL-DEC26', lessons: [
    L('les-tst-final-001', 'Game plan', { status: 'DRAFT', cards: [{ front: 'f', back: 'b' }], extra_items: [{ type: 'tf', prompt: 't', answer: true }], charts: [{ type: 'table', title: 'C', columns: ['a', 'b'], rows: [[1, 2]] }], game_mode: { type: 'time_trial', seconds_per_item: 20, goal_pct: 90 } }, [q(9)]),
    L('les-tst-final-002', 'Cheat sheet', { status: 'DRAFT' }, []),
    L('les-tst-bad', 'MAT8002 thing', { status: 'DRAFT' }, []),
  ] },
  { format: 'habitat.curriculum/1', pack_id: 'ACE-ZZZ9999-FINAL-DEC26', lessons: [L('les-z', 'Z', {}, [])] },
];

test('exam packs: order, quiz-set links, help fields, time trial, MAT8002 + unknown course refused', () => {
  const { lessons, report } = convertExamPacks(packs);
  assert.equal(report.skipped.length, 2);
  const c = 'my-cst8207';
  assert.deepEqual(lessons.map((l) => l.title), ['Start here: CST8207 final prep path', 'TST Quiz 1 — REAL', 'TST Quiz 1 — HELP', 'TST Quiz 1 — Mock 2', 'TST Quiz 1 — Mock 3', 'Game plan', 'Cheat sheet']);
  assert.ok(lessons.every((l, i) => l.position === -1000 + i && l.classId === c));
  const meta = (l) => JSON.parse(l.body.match(/^<!--acelab (\{.*?\})-->/)[1]);
  const real = meta(lessons[1]);
  assert.equal(real.badge, 'REAL');
  assert.deepEqual(real.quizSet.mocks, [appLessonId(c, 'les-tst-mock-v2'), appLessonId(c, 'les-tst-mock-v3')]);
  assert.equal(real.quizSet.help, appLessonId(c, 'les-tst-help'));
  const help = lessons[2].items[0];
  assert.equal(help.hint, 'h'); assert.match(help.help, /need to know/); assert.equal(help.wrong.alpha, 'nope');
  assert.equal(help.ref, appLessonId(c, 'les-tst-final-001'));
  assert.equal(lessons[3].items[0].fromQ, 1);
  const plan = lessons[5];
  assert.deepEqual(meta(plan).timer, { perItem: 20, goal: 90, auto: true });
  assert.match(plan.body, /\| a \| b \|/);
  assert.deepEqual(plan.items.map((i) => i.type), ['mc', 'tf', 'card']);
  const start = meta(lessons[0]);
  assert.equal(start.badge, 'START');
  assert.equal(start.links[0].id, plan.id);
  assert.equal(start.links.at(-1).title, 'Cheat sheet');
  // Stable ids across runs.
  assert.deepEqual(convertExamPacks(packs).lessons.map((l) => [l.id, l.items.map((i) => i.id)]), lessons.map((l) => [l.id, l.items.map((i) => i.id)]));
});

test('exam packs SQL: only lands in an owner-only (personal) class, re-runs cleanly, big lists chunked', () => {
  const db = makeDb();
  const { lessons } = convertExamPacks(packs);
  // A huge item list must be split under D1's statement limit and rejoin to valid JSON.
  lessons[1].items = Array.from({ length: 900 }, (_, n) => ({ id: `x${n}`, type: 'mc', q: `Synthetic 🟩 ${'long '.repeat(30)}${n}`, options: ['a', 'b'], answer: 0 }));
  const sql = examSql(lessons);
  assert.ok(sql.split('\n').every((line) => line.length < 100_000));
  db.raw.exec(sql);
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM lessons WHERE class_id = 'my-cst8207'").get().n, 0, 'no personal class yet -> nothing written');
  db.raw.exec("INSERT INTO classes (id, title, summary, visibility, owner_account_id, position) VALUES ('my-cst8207', 'CST', '', 'private', NULL, 1); INSERT INTO class_meta (class_id, access, subject, family, level, tags, status, icon, item_count, created_by) VALUES ('my-cst8207', 'personal', 'CST8207', '', 'college', '', 'DRAFT', 'book', 0, 'catalog');");
  db.raw.exec(sql); db.raw.exec(sql);
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM lessons WHERE class_id = 'my-cst8207'").get().n, lessons.length);
  const big = db.raw.prepare('SELECT items_json FROM lessons WHERE id = ?').get(lessons[1].id).items_json;
  assert.equal(JSON.parse(big).length, 900);
  const total = lessons.reduce((n, l) => n + l.items.length, 0);
  assert.equal(db.raw.prepare("SELECT item_count FROM class_meta WHERE class_id = 'my-cst8207'").get().item_count, total);
  // Public class is never touched.
  db.raw.exec("UPDATE class_meta SET access = 'public' WHERE class_id = 'my-cst8207'; DELETE FROM lessons WHERE class_id = 'my-cst8207';");
  db.raw.exec(sql);
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM lessons WHERE class_id = 'my-cst8207'").get().n, 0);
});
