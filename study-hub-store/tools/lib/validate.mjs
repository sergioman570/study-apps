// Pack validator. Used by `npm run check:packs` and by tests.
// release=true refuses anything that is not QA-cleared by Grizz.

import { answerSpread } from './balance.mjs';

const LEVELS = ['highschool', 'college', 'university', 'all'];
const DIFFS = ['starter', 'standard', 'exam'];
const TYPES = ['mc', 'tf', 'fib', 'card'];

export function validatePack(pack, { release = false } = {}) {
  const errors = [];
  const err = (m) => errors.push(`${pack?.packId ?? '?'}: ${m}`);

  if (!pack || typeof pack !== 'object') return ['pack is not an object'];
  if (pack.schema !== 1) err('schema must be 1');
  if (!/^SL[12]-[A-Z0-9]+(-[A-Z0-9]+)*$/.test(pack.packId ?? '')) err('packId must look like SL2-CIVICS-COL');
  for (const k of ['subject', 'family', 'version']) if (!pack[k]) err(`missing ${k}`);
  if (!LEVELS.includes(pack.level)) err(`level must be one of ${LEVELS.join('/')}`);
  if (!pack.qa?.status) err('missing qa.status');
  if (release && pack.qa?.status !== 'CLEARED') err(`qa.status is ${pack.qa?.status}: only CLEARED packs ship`);
  if (!Array.isArray(pack.sources) || pack.sources.length === 0) err('sources[] required (credits screen)');
  else for (const s of pack.sources) {
    if (!s.title || !s.licence) err(`source "${s.title ?? '?'}" needs title + licence`);
    else if (release && /CHECK/.test(s.licence)) err(`source "${s.title}" licence not confirmed`);
  }
  if (!Array.isArray(pack.topics) || pack.topics.length === 0) err('topics[] required');

  const ids = new Set();
  for (const t of pack.topics ?? []) {
    if (!t.id || !t.title) err('topic needs id + title');
    for (const i of t.items ?? []) {
      const where = `${i.id ?? '?'}`;
      if (!i.id) err('item without id');
      else if (ids.has(i.id)) err(`duplicate item id ${i.id}`);
      else ids.add(i.id);
      if (!TYPES.includes(i.type)) err(`${where}: bad type ${i.type}`);
      if (!DIFFS.includes(i.difficulty)) err(`${where}: bad difficulty ${i.difficulty}`);
      if (JSON.stringify(i).match(/\bCHECK\b/)) err(`${where}: unresolved CHECK`);
      if (i.type === 'mc') {
        if (!Array.isArray(i.options) || i.options.length < 2) err(`${where}: mc needs 2+ options`);
        else if (!Number.isInteger(i.answer) || i.answer < 0 || i.answer >= i.options.length) err(`${where}: mc answer out of range`);
        else if (new Set(i.options).size !== i.options.length) err(`${where}: duplicate options`);
      }
      if (i.type === 'tf' && typeof i.answer !== 'boolean') err(`${where}: tf answer must be true/false`);
      if (i.type === 'fib' && (!Array.isArray(i.accept) || i.accept.length === 0)) err(`${where}: fib needs accept[]`);
      if (i.type === 'card' && (!i.front || !i.back)) err(`${where}: card needs front + back`);
      if (i.type !== 'card' && !i.q) err(`${where}: missing q`);
    }
  }
  const spread = answerSpread(pack);
  if (release && spread.total >= 8 && spread.maxShare > 0.4)
    err(`mc answers not spread across A-D (${spread.counts.join('/')}); run the converter, it balances them`);
  return errors;
}

/** Shared answer check for fill-in-the-blank (also mirrored in the app). */
export function normalizeAnswer(s) {
  return String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
