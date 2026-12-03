import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { balanceAnswers, answerSpread } from '../lib/balance.mjs';
import { validatePack } from '../lib/validate.mjs';

const civics = () => JSON.parse(readFileSync(new URL('../../src/content/packs/SL2-CIVICS-ALL.json', import.meta.url)));

test('balancer keeps every correct answer and spreads A-D', () => {
  const before = civics();
  const right = (p) => Object.fromEntries(
    [...p.topics.flatMap((t) => t.items), ...p.extras.exam.mc].filter((i) => i.type === 'mc').map((i) => [i.id, i.options[i.answer]]));
  const after = balanceAnswers(civics());
  assert.deepEqual(right(after), right(before));
  const s = answerSpread(after);
  assert.ok(s.maxShare <= 0.3, `still skewed: ${s.counts}`);
  assert.ok(s.counts.every((c) => c > 0));
});

test('release gate refuses a skewed pack', () => {
  const p = civics();
  for (const i of p.topics.flatMap((t) => t.items)) if (i.type === 'mc') {
    const c = i.options[i.answer]; i.options = [c, ...i.options.filter((o) => o !== c)]; i.answer = 0;
  }
  assert.ok(validatePack(p, { release: true }).some((e) => /not spread/.test(e)));
});
