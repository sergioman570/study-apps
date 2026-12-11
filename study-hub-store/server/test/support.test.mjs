import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../src/index.mjs';
import { outbox } from '../src/mailer.mjs';
import { makeDb } from './d1.mjs';

// Synthetic identities only.
const OWNER = 'owner@example.test';
const L1 = 'learner.one@example.test';
const L2 = 'learner.two@example.test';
let env, now;
beforeEach(() => { outbox.length = 0; now = Date.UTC(2026, 11, 11, 12); env = { DB: makeDb(), MAIL_MODE: 'stub', OWNER_EMAIL: OWNER }; });
const call = async (method, path, { token, body, ip = '10.0.0.1', at } = {}) => {
  const res = await handle(new Request(`https://api.test${path}`, { method, headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip, ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }), env, at ?? now);
  return { status: res.status, body: await res.json() };
};
let ipN = 0;
async function signIn(email) {
  const ip = `10.0.1.${++ipN}`;
  await call('POST', '/v1/auth/start', { body: { email }, ip });
  const code = outbox.at(-1).variables.CODE;
  return (await call('POST', '/v1/auth/verify', { body: { email, code }, ip })).body;
}

test('tickets: learner files one, sees own list + reply; rate limit + honeypot; other learners cannot see it', async () => {
  const o = await signIn(OWNER); const a = await signIn(L1); const b = await signIn(L2);
  assert.equal((await call('POST', '/v1/tickets', { token: a.token, body: { kind: 'bug', title: 'x', details: 'd' } })).status, 400);
  assert.equal((await call('POST', '/v1/tickets', { token: a.token, body: { kind: 'bug', title: 'Timer stuck', details: 'd', website: 'spam' } })).status, 400);
  const t = await call('POST', '/v1/tickets', { token: a.token, body: { kind: 'bug', title: 'Timer stuck', details: 'It froze', appVersion: '2026.12.11', platform: 'web' } });
  assert.equal(t.status, 200); assert.match(t.body.ticket.id, /^tkt_[a-f0-9]{20}$/);
  assert.equal((await call('GET', '/v1/tickets', { token: b.token })).body.tickets.length, 0);
  assert.equal((await call('GET', '/v1/admin/tickets', { token: b.token })).status, 403);
  const list = await call('GET', '/v1/admin/tickets', { token: o.token });
  assert.equal(list.body.tickets.length, 1); assert.equal(list.body.tickets[0].email, L1);
  const u = await call('PATCH', `/v1/admin/tickets/${t.body.ticket.id}`, { token: o.token, body: { status: 'done', reply: 'Fixed, thanks!' } });
  assert.equal(u.status, 200);
  const mine = (await call('GET', '/v1/tickets', { token: a.token })).body.tickets[0];
  assert.equal(mine.status, 'done'); assert.equal(mine.reply, 'Fixed, thanks!');
  for (let i = 0; i < 4; i++) assert.equal((await call('POST', '/v1/tickets', { token: a.token, body: { kind: 'idea', title: `Idea ${i}`, details: 'd' } })).status, 200);
  assert.equal((await call('POST', '/v1/tickets', { token: a.token, body: { kind: 'idea', title: 'Too many', details: 'd' } })).status, 429);
});

test('owner contact cards: name, full email, classes, tickets; admin sees masked; no saves/planner ever', async () => {
  const o = await signIn(OWNER); const a = await signIn(L1);
  await call('PUT', '/v1/me/profile', { token: a.token, body: { displayName: 'Alex', school: 'Synthetic College', program: 'Networking', level: 'college' } });
  await call('PUT', '/v1/saves', { token: a.token, body: { revision: 0, data: { items: { secret: 1 } } } });
  await call('POST', '/v1/planner', { token: a.token, body: { kind: 'exam', course: 'X', title: 'Private exam', at: now, weight: 50, score: 40, outOf: 50 } });
  await call('POST', '/v1/tickets', { token: a.token, body: { kind: 'idea', title: 'Dark mode', details: 'pls' } });
  const cards = (await call('GET', '/v1/admin/accounts', { token: o.token })).body.accounts;
  const c = cards.find((x) => x.email === L1);
  assert.equal(c.name, 'Alex'); assert.equal(c.openTickets, 1); assert.equal(c.suspended, false);
  const d = await call('GET', `/v1/admin/accounts/${c.id}`, { token: o.token });
  assert.equal(d.status, 200); assert.equal(d.body.tickets.length, 1);
  const raw = JSON.stringify(d.body);
  for (const leak of ['secret', 'Private exam', '"score"', 'items']) assert.ok(!raw.includes(leak), `leaked ${leak}`);
  // Promote to admin: admin sees masked emails and no staff note.
  await call('POST', '/v1/admin/grant', { token: o.token, body: { accountId: c.id, role: 'admin' } });
  const b = await signIn(L2);
  const adminView = (await call('GET', '/v1/admin/accounts', { token: a.token })).body.accounts;
  assert.ok(adminView.every((x) => x.email.includes('***')));
  assert.equal((await call('POST', `/v1/admin/accounts/${adminView.find((x) => x.role === 'member').id}/action`, { token: a.token, body: { action: 'suspend' } })).status, 403);
  // Owner suspends L2: signed out at once and cannot sign back in to use the API.
  const l2 = cards.length ? (await call('GET', '/v1/admin/accounts', { token: o.token })).body.accounts.find((x) => x.email === L2) : null;
  assert.equal((await call('POST', `/v1/admin/accounts/${l2.id}/action`, { token: o.token, body: { action: 'suspend' } })).status, 200);
  assert.equal((await call('GET', '/v1/me', { token: b.token })).status, 401);
  const again = await signIn(L2);
  assert.equal((await call('GET', '/v1/me', { token: again.token })).status, 403);
  assert.equal((await call('POST', `/v1/admin/accounts/${l2.id}/action`, { token: o.token, body: { action: 'restore' } })).status, 200);
  assert.equal((await call('GET', '/v1/me', { token: again.token })).status, 200);
  // Owner can't be suspended; note is owner-only.
  const ownerId = (await call('GET', '/v1/me', { token: o.token })).body.account.id;
  assert.equal((await call('POST', `/v1/admin/accounts/${ownerId}/action`, { token: o.token, body: { action: 'suspend' } })).status, 409);
  assert.equal((await call('POST', `/v1/admin/accounts/${c.id}/action`, { token: o.token, body: { action: 'note', note: 'Grizz test acct' } })).status, 200);
  assert.equal((await call('GET', `/v1/admin/accounts/${c.id}`, { token: o.token })).body.account.note, 'Grizz test acct');
});

test('owner recovery: move an account to a new sign-in email; members get 403 on every people route', async () => {
  const o = await signIn(OWNER); const a = await signIn(L1);
  const id = (await call('GET', '/v1/admin/accounts', { token: o.token })).body.accounts.find((x) => x.email === L1).id;
  for (const [m, path] of [['GET', '/v1/admin/accounts'], ['GET', `/v1/admin/accounts/${id}`], ['GET', '/v1/admin/tickets']]) assert.equal((await call(m, path, { token: a.token })).status, 403, path);
  assert.equal((await call('POST', `/v1/admin/accounts/${id}/action`, { token: o.token, body: { action: 'email', email: OWNER } })).status, 409);
  assert.equal((await call('POST', `/v1/admin/accounts/${id}/action`, { token: o.token, body: { action: 'email', email: 'new.one@example.test' } })).status, 200);
  assert.equal((await call('GET', '/v1/me', { token: a.token })).status, 401);
  const n = await signIn('new.one@example.test');
  assert.equal((await call('GET', '/v1/me', { token: n.token })).body.account.id, id);
});
