import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../src/index.mjs';
import { outbox, buildSignInMail, sendSignInCode, MailRefused } from '../src/mailer.mjs';
import { makeDb } from './d1.mjs';

// Synthetic identities only.
const OWNER = 'owner@example.test';
const L1 = 'learner.one@example.test';
const L2 = 'learner.two@example.test';
let env, now;

beforeEach(() => {
  outbox.length = 0;
  now = Date.UTC(2026, 11, 10, 12);
  env = { DB: makeDb(), MAIL_MODE: 'stub', OWNER_EMAIL: OWNER };
});

const call = async (method, path, { token, body, ip = '10.0.0.1', at } = {}) => {
  const res = await handle(new Request(`https://api.test${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), env, at ?? now);
  return { status: res.status, body: await res.json() };
};

async function signIn(email) {
  const s = await call('POST', '/v1/auth/start', { body: { email } });
  assert.equal(s.status, 200, JSON.stringify(s.body));
  const code = outbox.at(-1).variables.CODE;
  const v = await call('POST', '/v1/auth/verify', { body: { email, code } });
  assert.equal(v.status, 200, JSON.stringify(v.body));
  return v.body;
}

test('mail payload: CODE is a 6-char string (leading zeroes kept), EXPIRES_MINUTES a number equal to server TTL', () => {
  const m = buildSignInMail({ to: L1, code: '004211', expiresMinutes: 10, serverTtlMinutes: 10 });
  assert.deepEqual(m.variables, { CODE: '004211', EXPIRES_MINUTES: 10 });
  for (const bad of [4211, '4211', '', undefined, null, '00421a', '0042110']) {
    assert.throws(() => buildSignInMail({ to: L1, code: bad, expiresMinutes: 10, serverTtlMinutes: 10 }), MailRefused);
  }
  for (const bad of ['10', undefined, null, 0, 10.5, 61]) {
    assert.throws(() => buildSignInMail({ to: L1, code: '123456', expiresMinutes: bad, serverTtlMinutes: 10 }), MailRefused);
  }
  assert.throws(() => buildSignInMail({ to: L1, code: '123456', expiresMinutes: 15, serverTtlMinutes: 10 }), /expiry-mismatch/);
});

test('every issued code passes the mail gate as a 6-digit string', async () => {
  for (let i = 0; i < 40; i++) {
    env.DB = makeDb();
    await call('POST', '/v1/auth/start', { body: { email: `u${i}@example.test` }, ip: `10.1.0.${i}` });
    const v = outbox.at(-1).variables;
    assert.match(v.CODE, /^\d{6}$/);
    assert.equal(typeof v.CODE, 'string');
    assert.equal(v.EXPIRES_MINUTES, 10);
  }
});

test('resend mode posts the published template with explicit variables, from backend only', async () => {
  const sent = [];
  const fetchImpl = async (url, init) => { sent.push({ url, init }); return new Response('{"id":"x"}', { status: 200 }); };
  const msg = buildSignInMail({ to: L1, code: '000123', expiresMinutes: 10, serverTtlMinutes: 10 });
  await sendSignInCode({ MAIL_MODE: 'resend', RESEND_API_KEY: 're_test_synthetic', MAIL_FROM: 'The Ops Desk <notifications@mail.theopsdesk.ca>', MAIL_TEMPLATE: 'ace-lab-sign-in-code' }, msg, { fetchImpl, idempotencyKey: 'k1' });
  const body = JSON.parse(sent[0].init.body);
  assert.equal(sent[0].url, 'https://api.resend.com/emails');
  assert.deepEqual(body, { from: 'The Ops Desk <notifications@mail.theopsdesk.ca>', to: [L1], template: { id: 'ace-lab-sign-in-code', variables: { CODE: '000123', EXPIRES_MINUTES: 10 } } });
  assert.equal(sent[0].init.headers['Idempotency-Key'], 'k1');
  await assert.rejects(sendSignInCode({ MAIL_MODE: 'resend' }, msg, { fetchImpl }), /not-configured/);
  await assert.rejects(sendSignInCode({}, msg, { fetchImpl }), /mail-off/);
  assert.equal(sent.length, 1);
});

test('mail off by default: start refuses and nothing is stored', async () => {
  delete env.MAIL_MODE;
  const r = await call('POST', '/v1/auth/start', { body: { email: L1 } });
  assert.equal(r.status, 503);
  assert.equal(outbox.length, 0);
});

test('anyone self-registers with an email code; no password, no invite; one account per email', async () => {
  const a = await signIn(L1);
  assert.equal(a.created, true);
  assert.equal(a.account.role, 'member');
  now += 61_000;
  const b = await signIn('  Learner.One@EXAMPLE.test ');
  assert.equal(b.created, false);
  assert.equal(b.account.id, a.account.id);
  const n = env.DB.raw.prepare('SELECT COUNT(*) AS n FROM accounts').get().n;
  assert.equal(n, 1);
});

test('owner identity is preserved and can never be duplicated or taken', async () => {
  const o = await signIn(OWNER);
  assert.equal(o.account.role, 'owner');
  // OWNER_EMAIL changed later: the existing owner stays, newcomer is a member.
  env.OWNER_EMAIL = L1;
  const l = await signIn(L1);
  assert.equal(l.account.role, 'member');
  assert.throws(() => env.DB.raw.prepare("INSERT INTO accounts (id,email,role,created_at) VALUES ('x','z@example.test','owner',1)").run(), /UNIQUE/);
  const g = await call('POST', '/v1/admin/grant', { token: o.token, body: { accountId: o.account.id, role: 'member' } });
  assert.equal(g.status, 409);
});

test('code rules: wrong, reused, expired, too many attempts, resend cooldown', async () => {
  await call('POST', '/v1/auth/start', { body: { email: L1 } });
  const code = outbox.at(-1).variables.CODE;
  const wrong = code === '000000' ? '000001' : '000000';
  assert.equal((await call('POST', '/v1/auth/verify', { body: { email: L1, code: wrong } })).status, 401);
  assert.equal((await call('POST', '/v1/auth/start', { body: { email: L1 } })).status, 429); // resend too soon
  assert.equal((await call('POST', '/v1/auth/verify', { body: { email: L1, code } })).status, 200);
  assert.equal((await call('POST', '/v1/auth/verify', { body: { email: L1, code } })).status, 401); // single use

  now += 61_000;
  await call('POST', '/v1/auth/start', { body: { email: L1 } });
  const c2 = outbox.at(-1).variables.CODE;
  assert.equal((await call('POST', '/v1/auth/verify', { body: { email: L1, code: c2 }, at: now + 10 * 60_000 + 1 })).body.error, 'code-expired');

  now += 61_000;
  await call('POST', '/v1/auth/start', { body: { email: L1 } }); // resend replaces the old code
  const c3 = outbox.at(-1).variables.CODE;
  const bad = c3 === '999999' ? '999998' : '999999';
  for (let i = 0; i < 5; i++) await call('POST', '/v1/auth/verify', { body: { email: L1, code: bad } });
  assert.equal((await call('POST', '/v1/auth/verify', { body: { email: L1, code: c3 } })).body.error, 'too-many-attempts');
});

test('daily send cap protects the shared free allowance', async () => {
  env.DAILY_SEND_CAP = '3';
  for (let i = 0; i < 3; i++) assert.equal((await call('POST', '/v1/auth/start', { body: { email: `c${i}@example.test` } })).status, 200);
  const r = await call('POST', '/v1/auth/start', { body: { email: 'c9@example.test' } });
  assert.equal(r.body.error, 'daily-cap');
  assert.equal(outbox.length, 3);
});

test('shared lessons open only after enrollment; completion is per account', async () => {
  const a = await signIn(L1);
  const b = await signIn(L2);
  const list = await call('GET', '/v1/classes', { token: a.token });
  const civ = list.body.classes.find((c) => c.id === 'civics-starter');
  assert.equal(civ.enrolled, false);
  assert.equal(civ.lessonCount, 12);
  assert.equal((await call('GET', '/v1/lessons/civics-starter-t1', { token: a.token })).status, 403);
  assert.equal((await call('POST', '/v1/classes/civics-starter/enroll', { token: a.token })).status, 200);
  const l = await call('GET', '/v1/lessons/civics-starter-t1', { token: a.token });
  assert.equal(l.status, 200);
  assert.ok(l.body.lesson.bodyMd.length > 100);
  assert.equal((await call('POST', '/v1/lessons/civics-starter-t1/complete', { token: a.token })).status, 200);
  const d = await call('GET', '/v1/classes/civics-starter', { token: a.token });
  assert.equal(d.body.lessons.find((x) => x.id === 'civics-starter-t1').done, true);
  // learner two: still locked, and sees none of learner one's completion
  assert.equal((await call('GET', '/v1/lessons/civics-starter-t1', { token: b.token })).status, 403);
  await call('POST', '/v1/classes/civics-starter/enroll', { token: b.token });
  const d2 = await call('GET', '/v1/classes/civics-starter', { token: b.token });
  assert.equal(d2.body.lessons.find((x) => x.id === 'civics-starter-t1').done, false);
});

test('private class: visible to its owner only, never to admins or learners', async () => {
  const o = await signIn(OWNER);
  const a = await signIn(L1);
  env.DB.raw.exec(`INSERT INTO classes (id,title,visibility,owner_account_id) VALUES ('owner-private','Synthetic private prep','private','${o.account.id}');
    INSERT INTO lessons (id,class_id,position,title,body_md) VALUES ('owner-private-1','owner-private',1,'Private synthetic lesson','PRIVATE-MARKER-7731');`);
  await call('POST', '/v1/admin/grant', { token: o.token, body: { accountId: a.account.id, role: 'admin' } });
  const seen = await call('GET', '/v1/classes', { token: a.token });
  assert.ok(!JSON.stringify(seen.body).includes('owner-private'));
  assert.equal((await call('POST', '/v1/classes/owner-private/enroll', { token: a.token })).status, 404);
  assert.equal((await call('GET', '/v1/lessons/owner-private-1', { token: a.token })).status, 404);
  assert.ok((await call('GET', '/v1/classes', { token: o.token })).body.classes.some((c) => c.id === 'owner-private'));
});

test('admin needs an explicit owner grant and still sees no study work', async () => {
  const o = await signIn(OWNER);
  const a = await signIn(L1);
  const b = await signIn(L2);
  await call('PUT', '/v1/saves', { token: b.token, body: { baseRevision: 0, data: { items: { q1: { seen: 1, right: 1, last: 1 } }, note: 'SAVE-MARKER-5512' } } });
  assert.equal((await call('GET', '/v1/admin/accounts', { token: a.token })).status, 403);
  assert.equal((await call('POST', '/v1/admin/grant', { token: a.token, body: { accountId: a.account.id, role: 'admin' } })).status, 403);
  assert.equal((await call('POST', '/v1/admin/grant', { token: o.token, body: { accountId: a.account.id, role: 'admin' } })).status, 200);
  const list = await call('GET', '/v1/admin/accounts', { token: a.token });
  assert.equal(list.status, 200);
  const text = JSON.stringify(list.body);
  assert.ok(!text.includes('SAVE-MARKER'));
  assert.ok(!text.includes(L2), 'emails are masked');
  assert.deepEqual(Object.keys(list.body.accounts[0]).sort(), ['classCount', 'createdAt', 'email', 'id', 'lastSeenAt', 'name', 'openTickets', 'program', 'role', 'school', 'suspended']);
  // admin cannot grant
  assert.equal((await call('POST', '/v1/admin/grant', { token: a.token, body: { accountId: b.account.id, role: 'admin' } })).status, 403);
});

test('saves are account-scoped, restore on a second device, and an older client never overwrites a newer save', async () => {
  const a = await signIn(L1);
  const b = await signIn(L2);
  // device 1
  const w1 = await call('PUT', '/v1/saves', { token: a.token, body: { baseRevision: 0, data: { v: 'A1' } } });
  assert.equal(w1.body.revision, 1);
  const w2 = await call('PUT', '/v1/saves', { token: a.token, body: { baseRevision: 1, data: { v: 'A2' } } });
  assert.equal(w2.body.revision, 2);
  // device 2, same account: fresh sign-in restores only A's work
  now += 61_000;
  const a2 = await signIn(L1);
  const r = await call('GET', '/v1/saves', { token: a2.token });
  assert.deepEqual(r.body.data, { v: 'A2' });
  // learner two sees only their own (empty) save
  assert.equal((await call('GET', '/v1/saves', { token: b.token })).body.data, null);
  // rolled-back client still on revision 1 tries to write: refused, newer kept
  const stale = await call('PUT', '/v1/saves', { token: a.token, body: { baseRevision: 1, data: { v: 'OLD' } } });
  assert.equal(stale.status, 409);
  assert.deepEqual(stale.body.current.data, { v: 'A2' });
  const stale0 = await call('PUT', '/v1/saves', { token: a.token, body: { baseRevision: 0, data: { v: 'OLD0' } } });
  assert.equal(stale0.status, 409);
  assert.deepEqual((await call('GET', '/v1/saves', { token: a.token })).body.data, { v: 'A2' });
  const hist = env.DB.raw.prepare('SELECT revision FROM save_history ORDER BY revision').all().map((x) => x.revision);
  assert.deepEqual(hist, [1, 2]);
});

test('sign-out ends that session only; account switch keeps sessions separate', async () => {
  const a = await signIn(L1);
  const b = await signIn(L2);
  assert.equal((await call('POST', '/v1/auth/signout', { token: a.token })).status, 200);
  assert.equal((await call('GET', '/v1/me', { token: a.token })).status, 401);
  assert.equal((await call('GET', '/v1/me', { token: b.token })).body.account.id, b.account.id);
});

test('no route answers without a session', async () => {
  for (const [m, p] of [['GET', '/v1/me'], ['GET', '/v1/classes'], ['GET', '/v1/saves'], ['PUT', '/v1/saves'], ['GET', '/v1/admin/accounts']]) {
    assert.equal((await call(m, p, { body: m === 'PUT' ? {} : undefined })).status, 401, p);
  }
});

test('owner-private class loaded before owner signs up is invisible, then claimed by the owner only', async () => {
  env.DB.raw.exec(`INSERT INTO classes (id,title,visibility,owner_account_id) VALUES ('prep','Synthetic finals prep','private',NULL);
    INSERT INTO lessons (id,class_id,position,title,body_md,items_json) VALUES ('prep-1','prep',1,'Synthetic lesson','body','[{"id":"x1","type":"tf","q":"Synthetic?","answer":true}]');`);
  const a = await signIn(L1);
  assert.ok(!JSON.stringify((await call('GET', '/v1/classes', { token: a.token })).body).includes('prep'));
  const o = await signIn(OWNER);
  assert.ok((await call('GET', '/v1/classes', { token: o.token })).body.classes.some((c) => c.id === 'prep'));
  await call('POST', '/v1/classes/prep/enroll', { token: o.token });
  const l = await call('GET', '/v1/lessons/prep-1', { token: o.token });
  assert.deepEqual(l.body.lesson.items, [{ id: 'x1', type: 'tf', q: 'Synthetic?', answer: true }]);
  assert.equal((await call('GET', '/v1/lessons/prep-1', { token: a.token })).status, 404);
});
