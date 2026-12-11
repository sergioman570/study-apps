import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../src/index.mjs';
import { outbox } from '../src/mailer.mjs';
import { makeDb } from './d1.mjs';

// Synthetic people and synthetic grades only.
const OWNER = 'owner@example.test', L1 = 'learner.one@example.test';
let env, now;
const call = async (method, path, { token, body } = {}) => {
  const res = await handle(new Request(`https://api.test${path}`, {
    method, headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.9', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), env, now);
  return { status: res.status, body: await res.json() };
};
async function signIn(email) {
  now += 61_000;
  await call('POST', '/v1/auth/start', { body: { email } });
  const v = await call('POST', '/v1/auth/verify', { body: { email, code: outbox.at(-1).variables.CODE } });
  return v.body.token;
}
beforeEach(() => { outbox.length = 0; now = Date.UTC(2026, 11, 10, 12); env = { DB: makeDb(), MAIL_MODE: 'stub', OWNER_EMAIL: OWNER }; });

const exam = { kind: 'exam', course: 'TST1001', title: 'Final exam', at: Date.UTC(2026, 11, 17, 14), weight: 30 };

test('planner: create, list, edit grade, delete; private to the account (owner included)', async () => {
  const o = await signIn(OWNER), l = await signIn(L1);
  const c = await call('POST', '/v1/planner', { token: l, body: exam });
  assert.equal(c.status, 200);
  const id = c.body.id;
  assert.equal((await call('GET', '/v1/planner', { token: l })).body.items.length, 1);
  assert.equal((await call('GET', '/v1/planner', { token: o })).body.items.length, 0, 'owner cannot see a learner planner');
  assert.equal((await call('PUT', `/v1/planner/${id}`, { token: o, body: exam })).status, 404, 'owner cannot edit it');
  assert.equal((await call('DELETE', `/v1/planner/${id}`, { token: o })).status, 404, 'owner cannot delete it');
  const e = await call('PUT', `/v1/planner/${id}`, { token: l, body: { ...exam, score: 41, outOf: 50, done: true } });
  assert.equal(e.status, 200);
  const it = (await call('GET', '/v1/planner', { token: l })).body.items[0];
  assert.deepEqual([it.score, it.outOf, it.done, it.weight], [41, 50, true, 30]);
  assert.equal((await call('DELETE', `/v1/planner/${id}`, { token: l })).status, 200);
  assert.equal((await call('GET', '/v1/planner', { token: l })).body.items.length, 0);
  assert.equal((await call('GET', '/v1/planner')).status, 401);
});

test('planner: bad input refused; import is re-runnable by extId', async () => {
  const l = await signIn(L1);
  assert.equal((await call('POST', '/v1/planner', { token: l, body: { kind: 'party', title: 'x', at: 1 } })).status, 400);
  assert.equal((await call('POST', '/v1/planner', { token: l, body: { kind: 'exam', title: '', at: 1 } })).status, 400);
  const items = [{ ...exam, extId: 'src-1' }, { kind: 'class', course: 'TST1001', title: 'Lecture', at: Date.UTC(2026, 8, 3, 14), endAt: Date.UTC(2026, 8, 3, 16), repeat: 'weekly', until: Date.UTC(2026, 11, 5), extId: 'src-2' }];
  assert.equal((await call('POST', '/v1/planner/import', { token: l, body: { items } })).body.imported, 2);
  await call('POST', '/v1/planner/import', { token: l, body: { items: [{ ...items[0], score: 9, outOf: 10 }, items[1]] } });
  const all = (await call('GET', '/v1/planner', { token: l })).body.items;
  assert.equal(all.length, 2, 'no duplicates on re-import');
  assert.equal(all.find((x) => x.extId === 'src-1').score, 9);
  assert.equal(all.find((x) => x.extId === 'src-2').repeat, 'weekly');
  assert.equal((await call('POST', '/v1/planner/import', { token: l, body: { items: [exam, { kind: 'bad' }] } })).status, 400, 'all or nothing');
});
