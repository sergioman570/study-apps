import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../src/index.mjs';
import { outbox } from '../src/mailer.mjs';
import { makeDb } from './d1.mjs';

// Synthetic identities and synthetic classes only.
const OWNER = 'owner@example.test', A = 'admin.one@example.test', L1 = 'learner.one@example.test', L2 = 'learner.two@example.test';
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
  assert.equal(v.status, 200, JSON.stringify(v.body));
  return v.body.token;
}
const ids = (r) => r.body.classes.map((c) => c.id).filter((x) => x !== 'civics-starter').sort();

beforeEach(() => {
  outbox.length = 0;
  now = Date.UTC(2026, 11, 10, 12);
  env = { DB: makeDb(), MAIL_MODE: 'stub', OWNER_EMAIL: OWNER };
  env.DB.raw.exec(`
    INSERT INTO classes (id,title,summary,visibility,owner_account_id,position) VALUES
      ('pub','Public','', 'shared', NULL, 1), ('cod','Code class','', 'shared', NULL, 2), ('drf','Draft','', 'shared', NULL, 3), ('own','Owner private','', 'private', NULL, 4);
    INSERT INTO class_meta (class_id, access, join_code, status, tags) VALUES ('pub','public',NULL,'CLEARED','networking it'), ('cod','code','K7Q2MX','CLEARED','cst'), ('drf','draft',NULL,'DRAFT','biology');
    INSERT INTO lessons (id,class_id,position,title,body_md,items_json) VALUES ('cod-1','cod',1,'L','body','[{"id":"a","type":"tf","q":"x","answer":true}]'), ('own-1','own',1,'Mine','secret notes',NULL);
    INSERT INTO owner_vault (key, owner_account_id, data, source, imported_at) VALUES ('studyhub.backup', NULL, '{"marks":"synthetic"}', 'test', 1);
  `);
});

test('profile: set and read back; unknown level is dropped', async () => {
  const t = await signIn(L1);
  assert.equal((await call('GET', '/v1/me', { token: t })).body.profile, null);
  const p = await call('PUT', '/v1/me/profile', { token: t, body: { displayName: 'Lee', school: 'Algonquin College', program: 'Cybersecurity', level: 'college' } });
  assert.equal(p.status, 200);
  assert.equal((await call('GET', '/v1/me', { token: t })).body.profile.school, 'Algonquin College');
  const bad = await call('PUT', '/v1/me/profile', { token: t, body: { displayName: 'Lee', level: 'wizard' } });
  assert.equal(bad.body.profile.level, '');
});

test('visibility: member sees public only; code class needs the code; draft is staff-only; owner-private is owner-only (not admins)', async () => {
  const o = await signIn(OWNER), a = await signIn(A), m = await signIn(L1);
  const acc = (await call('GET', '/v1/admin/accounts', { token: o })).body.accounts.find((x) => x.email.startsWith('ad'));
  await call('POST', '/v1/admin/grant', { token: o, body: { accountId: acc.id, role: 'admin' } });
  assert.deepEqual(ids(await call('GET', '/v1/classes', { token: m })), ['pub']);
  assert.deepEqual(ids(await call('GET', '/v1/classes', { token: a })), ['cod', 'drf', 'pub']);
  assert.deepEqual(ids(await call('GET', '/v1/classes', { token: o })), ['cod', 'drf', 'own', 'pub']);
  assert.equal((await call('POST', '/v1/classes/drf/enroll', { token: m })).status, 404);
  assert.equal((await call('POST', '/v1/classes/cod/enroll', { token: m })).status, 404);
  assert.equal((await call('GET', '/v1/lessons/own-1', { token: a })).status, 404);
  // join by code (case-insensitive), then it lists and opens
  assert.equal((await call('POST', '/v1/classes/join', { token: m, body: { code: 'nope99' } })).status, 404);
  const j = await call('POST', '/v1/classes/join', { token: m, body: { code: 'k7q2mx' } });
  assert.equal(j.body.classId, 'cod');
  assert.deepEqual(ids(await call('GET', '/v1/classes', { token: m })), ['cod', 'pub']);
  assert.equal((await call('GET', '/v1/lessons/cod-1', { token: m })).status, 200);
  // only the owner ever sees join codes
  assert.equal((await call('GET', '/v1/classes', { token: m })).body.classes.find((c) => c.id === 'cod').joinCode, undefined);
  assert.equal((await call('GET', '/v1/classes', { token: o })).body.classes.find((c) => c.id === 'cod').joinCode, 'K7Q2MX');
});

test('owner claims private classes and the Study Hub archive on first sign-in, and starts enrolled', async () => {
  const o = await signIn(OWNER);
  const own = (await call('GET', '/v1/classes', { token: o })).body.classes.find((c) => c.id === 'own');
  assert.equal(own.enrolled, true);
  assert.equal((await call('GET', '/v1/lessons/own-1', { token: o })).body.lesson.bodyMd, 'secret notes');
  const v = await call('GET', '/v1/owner/vault', { token: o });
  assert.deepEqual(v.body.entries.map((e) => e.key), ['studyhub.backup']);
  assert.equal((await call('GET', '/v1/owner/vault/studyhub.backup', { token: o })).body.entry.data, '{"marks":"synthetic"}');
  const m = await signIn(L1);
  assert.equal((await call('GET', '/v1/owner/vault', { token: m })).status, 403);
});

test('owner publishes a draft, moves a class to a join code, and only the owner can', async () => {
  const o = await signIn(OWNER), m = await signIn(L1);
  assert.equal((await call('POST', '/v1/admin/class-access', { token: m, body: { classId: 'drf', access: 'public' } })).status, 403);
  await call('POST', '/v1/admin/class-access', { token: o, body: { classId: 'drf', access: 'public' } });
  assert.ok(ids(await call('GET', '/v1/classes', { token: m })).includes('drf'));
  const r = await call('POST', '/v1/admin/class-access', { token: o, body: { classId: 'pub', access: 'code' } });
  assert.match(r.body.joinCode, /^[A-Z2-9]{6}$/);
  assert.ok(!ids(await call('GET', '/v1/classes', { token: m })).includes('pub'));
  assert.equal((await call('POST', '/v1/admin/class-access', { token: o, body: { classId: 'own', access: 'public' } })).status, 404);
});

test('learners make their own classes; nobody else (admins and owner included) can see them', async () => {
  const o = await signIn(OWNER), m = await signIn(L1), m2 = await signIn(L2);
  const c = await call('POST', '/v1/my/classes', { token: m, body: { title: 'ENG 101', subject: 'English' } });
  assert.equal(c.status, 200);
  const id = c.body.classId;
  const l = await call('POST', `/v1/my/classes/${id}/lessons`, { token: m, body: { title: 'Thesis', bodyMd: 'notes', items: [{ type: 'card', front: 'Thesis', back: 'Main claim' }, { type: 'mc', q: 'Where?', options: ['Intro', 'Title'], answer: 0 }, { type: 'tf', q: 'Q?', answer: false }] } });
  assert.equal(l.status, 200);
  const mine = (await call('GET', '/v1/classes', { token: m })).body.classes.find((x) => x.id === id);
  assert.equal(mine.enrolled, true); assert.equal(mine.mine, true); assert.equal(mine.itemCount, 3);
  for (const t of [o, m2]) {
    assert.ok(!ids(await call('GET', '/v1/classes', { token: t })).includes(id));
    assert.equal((await call('GET', `/v1/lessons/${l.body.lessonId}`, { token: t })).status, 404);
    assert.equal((await call('POST', `/v1/my/classes/${id}/lessons`, { token: t, body: { title: 'x' } })).status, 404);
    assert.equal((await call('PUT', `/v1/my/lessons/${l.body.lessonId}`, { token: t, body: { title: 'x' } })).status, 404);
  }
  assert.equal((await call('POST', `/v1/my/classes/${id}/lessons`, { token: m, body: { title: 'bad', items: [{ type: 'mc', q: 'x', options: ['a'], answer: 3 }] } })).status, 400);
  const e = await call('PUT', `/v1/my/lessons/${l.body.lessonId}`, { token: m, body: { title: 'Thesis v2', bodyMd: 'n', items: [] } });
  assert.equal(e.status, 200);
  assert.equal((await call('GET', `/v1/lessons/${l.body.lessonId}`, { token: m })).body.lesson.title, 'Thesis v2');
});

test('leaving a class keeps progress; joining again restores it', async () => {
  const m = await signIn(L1);
  await call('POST', '/v1/classes/join', { token: m, body: { code: 'K7Q2MX' } });
  await call('POST', '/v1/lessons/cod-1/complete', { token: m });
  await call('POST', '/v1/classes/cod/leave', { token: m });
  assert.ok(!ids(await call('GET', '/v1/classes', { token: m })).includes('cod'));
  await call('POST', '/v1/classes/join', { token: m, body: { code: 'K7Q2MX' } });
  const c = (await call('GET', '/v1/classes', { token: m })).body.classes.find((x) => x.id === 'cod');
  assert.equal(c.doneCount, 1);
});

test('lesson navigation: prev/next ids within the class', async () => {
  const o = await signIn(OWNER);
  env.DB.raw.exec("INSERT INTO lessons (id,class_id,position,title,body_md) VALUES ('pub-1','pub',1,'a','x'),('pub-2','pub',2,'b','y')");
  await call('POST', '/v1/classes/pub/enroll', { token: o });
  const l = (await call('GET', '/v1/lessons/pub-1', { token: o })).body.lesson;
  assert.equal(l.prevId, null); assert.equal(l.nextId, 'pub-2');
});
