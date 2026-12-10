import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertPacks, toSql } from '../gen-packs.mjs';

const lesson = (id, extra = {}) => ({ lesson_id: id, title: `T ${id}`, content: 'Body', sources: [{ title: 'OpenStax', url: 'https://openstax.org' }],
  drill: { kind: 'quiz', items: [{ prompt: 'Q', choices: ['a', 'b'], answer: 1, why: 'w' }, { prompt: 'bad', choices: ['a'], answer: 3 }] },
  ace_lab: { status: 'DRAFT', subject: 'Biology', family: 'Sciences', audience: 'highschool', cards: [{ front: 'f', back: 'b' }], extra_items: [{ type: 'tf', prompt: 'p', answer: true }] }, ...extra });

test('packs: drafts stay draft, cleared go public, banned/unsourced refused', () => {
  const p = { format: 'habitat.curriculum/1', pack_id: 'X', lessons: [
    lesson('les-a-001'),
    lesson('les-a-002', { ace_lab: { ...lesson('x').ace_lab, status: 'CLEARED' } }),
    lesson('les-a-003', { title: 'MAT8002 review' }),
    lesson('les-a-004', { sources: [] }),
  ] };
  const { classes, report } = convertPacks([p, { format: 'other', lessons: [lesson('z')] }]);
  assert.equal(report.lessons, 2);
  assert.equal(report.skipped.length, 3);
  const draft = classes.find((c) => c.id.endsWith('-draft'));
  const pub = classes.find((c) => !c.id.endsWith('-draft'));
  assert.equal(draft.access, 'draft');
  assert.equal(pub.access, 'public');
  assert.equal(draft.lessons[0].items.length, 3); // mc + tf + card; broken mc dropped
  assert.match(draft.lessons[0].body, /openstax\.org/);
  const again = convertPacks([p]).classes;
  assert.deepEqual(again.map((c) => c.lessons.map((l) => [l.id, l.items.map((i) => i.id)])), classes.map((c) => c.lessons.map((l) => [l.id, l.items.map((i) => i.id)])));
  assert.match(toSql(classes), /'draft'/);
});
