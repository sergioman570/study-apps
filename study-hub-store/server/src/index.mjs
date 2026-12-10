// Ace Lab API (Cloudflare Worker + D1). Public self-signup with an emailed
// 6-digit code; no passwords, no invites. Every read and write below is scoped
// to the signed-in account. Admins manage accounts but never see study work.
import { buildSignInMail, MailRefused, sendSignInCode } from './mailer.mjs';
import { maskEmail, newCode, newId, newToken, normalizeEmail, sha256Hex } from './util.mjs';

const CODE_TTL_MIN = 10;
const RESEND_AFTER_S = 60;
const MAX_ATTEMPTS = 5;
const SESSION_DAYS = 30;
const MAX_SAVE_BYTES = 256 * 1024;

const num = (v, d) => (Number.isFinite(Number(v)) && v !== undefined && v !== '' ? Number(v) : d);

class HttpError extends Error {
  constructor(status, code, extra) { super(code); this.status = status; this.code = code; this.extra = extra; }
}

const json = (status, body, cors) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors },
});

function corsFor(req, env) {
  const origin = req.headers.get('Origin');
  const allowed = (env.CORS_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    Vary: 'Origin',
  };
}

async function body(req) {
  try { return await req.json(); } catch { throw new HttpError(400, 'bad-json'); }
}

/** Fixed-window counter. Returns false once `limit` is reached inside the window. */
async function hit(db, key, windowS, limit, now) {
  const row = await db.prepare('SELECT window_start, count FROM rate WHERE key = ?').bind(key).first();
  if (!row || now - row.window_start >= windowS * 1000) {
    await db.prepare('INSERT INTO rate (key, window_start, count) VALUES (?, ?, 1) ON CONFLICT(key) DO UPDATE SET window_start = excluded.window_start, count = 1').bind(key, now).run();
    return true;
  }
  if (row.count >= limit) return false;
  await db.prepare('UPDATE rate SET count = count + 1 WHERE key = ?').bind(key).run();
  return true;
}

async function peek(db, key, windowS, now) {
  const row = await db.prepare('SELECT window_start, count FROM rate WHERE key = ?').bind(key).first();
  return !row || now - row.window_start >= windowS * 1000 ? 0 : row.count;
}

// ---------- auth ----------

async function startSignIn(req, env, now) {
  const db = env.DB;
  const { email: raw } = await body(req);
  const email = normalizeEmail(raw);
  if (!email) throw new HttpError(400, 'bad-email');
  if ((env.MAIL_MODE ?? 'off') === 'off') throw new HttpError(503, 'mail-off');

  const prev = await db.prepare('SELECT sent_at FROM login_codes WHERE email = ?').bind(email).first();
  if (prev && now - prev.sent_at < RESEND_AFTER_S * 1000) {
    throw new HttpError(429, 'resend-too-soon', { resendAfterSeconds: Math.ceil((RESEND_AFTER_S * 1000 - (now - prev.sent_at)) / 1000) });
  }
  // Shared company Resend free tier: stay under its daily and monthly allowance.
  const day = 86400, month = 30 * 86400;
  if (await peek(db, 'mail:day', day, now) >= num(env.DAILY_SEND_CAP, 80)) throw new HttpError(429, 'daily-cap');
  if (await peek(db, 'mail:month', month, now) >= num(env.MONTHLY_SEND_CAP, 2500)) throw new HttpError(429, 'monthly-cap');
  if (!(await hit(db, `email:${email}`, 3600, 5, now))) throw new HttpError(429, 'too-many-for-email');
  const ip = req.headers.get('CF-Connecting-IP') ?? 'unknown';
  if (!(await hit(db, `ip:${ip}`, 3600, 20, now))) throw new HttpError(429, 'too-many-for-ip');

  const code = newCode();
  const msg = buildSignInMail({ to: email, code, expiresMinutes: CODE_TTL_MIN, serverTtlMinutes: CODE_TTL_MIN });
  const codeHash = await sha256Hex(`${email}:${code}`);
  try {
    await sendSignInCode(env, msg, { fetchImpl: env.__fetch ?? fetch, idempotencyKey: `signin-${codeHash.slice(0, 32)}` });
  } catch (e) {
    if (e instanceof MailRefused) throw new HttpError(502, 'mail-failed');
    throw e;
  }
  await hit(db, 'mail:day', day, 1e9, now);
  await hit(db, 'mail:month', month, 1e9, now);
  await db.prepare(`INSERT INTO login_codes (email, code_hash, expires_at, attempts, sent_at) VALUES (?, ?, ?, 0, ?)
    ON CONFLICT(email) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, sent_at = excluded.sent_at`)
    .bind(email, codeHash, now + CODE_TTL_MIN * 60_000, now).run();
  // Same answer whether or not an account exists.
  return { ok: true, expiresMinutes: CODE_TTL_MIN, resendAfterSeconds: RESEND_AFTER_S };
}

async function verifySignIn(req, env, now) {
  const db = env.DB;
  const { email: raw, code } = await body(req);
  const email = normalizeEmail(raw);
  if (!email || typeof code !== 'string' || !/^\d{6}$/.test(code)) throw new HttpError(400, 'bad-code');
  const row = await db.prepare('SELECT code_hash, expires_at, attempts FROM login_codes WHERE email = ?').bind(email).first();
  if (!row) throw new HttpError(401, 'no-code');
  if (now > row.expires_at) throw new HttpError(401, 'code-expired');
  if (row.attempts >= MAX_ATTEMPTS) throw new HttpError(429, 'too-many-attempts');
  if ((await sha256Hex(`${email}:${code}`)) !== row.code_hash) {
    await db.prepare('UPDATE login_codes SET attempts = attempts + 1 WHERE email = ?').bind(email).run();
    throw new HttpError(401, 'wrong-code');
  }
  await db.prepare('DELETE FROM login_codes WHERE email = ?').bind(email).run(); // single use

  let acct = await db.prepare('SELECT id, email, role FROM accounts WHERE email = ?').bind(email).first();
  let created = false;
  if (!acct) {
    // The configured owner email becomes owner only if no owner exists yet.
    // An existing owner is never replaced; the unique index backs this up.
    const ownerEmail = normalizeEmail(env.OWNER_EMAIL ?? '');
    const hasOwner = await db.prepare("SELECT 1 AS x FROM accounts WHERE role = 'owner'").first();
    const role = ownerEmail && email === ownerEmail && !hasOwner ? 'owner' : 'member';
    const id = newId('acct');
    // INSERT OR IGNORE + re-read: two racing verifies still end on one account.
    await db.prepare('INSERT OR IGNORE INTO accounts (id, email, role, created_at) VALUES (?, ?, ?, ?)').bind(id, email, role, now).run();
    acct = await db.prepare('SELECT id, email, role FROM accounts WHERE email = ?').bind(email).first();
    created = acct.id === id;
    // Owner-private classes loaded before the owner first signed in are
    // created unowned (invisible to everyone) and claimed here.
    if (created && acct.role === 'owner') {
      await db.prepare("UPDATE classes SET owner_account_id = ? WHERE visibility = 'private' AND owner_account_id IS NULL").bind(acct.id).run();
    }
  }
  const token = newToken();
  await db.prepare('INSERT INTO sessions (token_hash, account_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256Hex(token), acct.id, now, now + SESSION_DAYS * 86400_000).run();
  return { token, created, account: { id: acct.id, email: acct.email, role: acct.role } };
}

async function auth(req, env, now) {
  const h = req.headers.get('Authorization') ?? '';
  const m = /^Bearer ([0-9a-f]{64})$/.exec(h);
  if (!m) throw new HttpError(401, 'signed-out');
  const row = await env.DB.prepare(
    'SELECT a.id, a.email, a.role, s.expires_at, s.token_hash FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE s.token_hash = ?',
  ).bind(await sha256Hex(m[1])).first();
  if (!row || now > row.expires_at) throw new HttpError(401, 'signed-out');
  return row;
}

// ---------- classes / lessons ----------

async function canSeeClass(db, me, classId) {
  const c = await db.prepare('SELECT id, title, summary, visibility, owner_account_id FROM classes WHERE id = ?').bind(classId).first();
  if (!c) return null;
  if (c.visibility === 'private' && c.owner_account_id !== me.id) return null; // private = its owner only, admins included
  return c;
}

async function isEnrolled(db, me, classId) {
  return !!(await db.prepare('SELECT 1 AS x FROM enrollments WHERE account_id = ? AND class_id = ?').bind(me.id, classId).first());
}

async function listClasses(env, me) {
  const { results } = await env.DB.prepare(`
    SELECT c.id, c.title, c.summary, c.visibility,
      (SELECT COUNT(*) FROM lessons l WHERE l.class_id = c.id) AS lessonCount,
      EXISTS(SELECT 1 FROM enrollments e WHERE e.class_id = c.id AND e.account_id = ?1) AS enrolled
    FROM classes c
    WHERE c.visibility = 'shared' OR c.owner_account_id = ?1
    ORDER BY c.position, c.title`).bind(me.id).all();
  return { classes: results.map((c) => ({ ...c, enrolled: !!c.enrolled })) };
}

async function enroll(env, me, classId, now) {
  const c = await canSeeClass(env.DB, me, classId);
  if (!c) throw new HttpError(404, 'no-class');
  await env.DB.prepare('INSERT OR IGNORE INTO enrollments (account_id, class_id, created_at) VALUES (?, ?, ?)').bind(me.id, classId, now).run();
  return { ok: true };
}

async function classDetail(env, me, classId) {
  const db = env.DB;
  const c = await canSeeClass(db, me, classId);
  if (!c) throw new HttpError(404, 'no-class');
  if (!(await isEnrolled(db, me, classId))) throw new HttpError(403, 'not-enrolled');
  const { results } = await db.prepare(`
    SELECT l.id, l.title, l.position, l.pack_id AS packId, l.topic_id AS topicId,
      EXISTS(SELECT 1 FROM completions k WHERE k.lesson_id = l.id AND k.account_id = ?2) AS done
    FROM lessons l WHERE l.class_id = ?1 ORDER BY l.position`).bind(classId, me.id).all();
  return { class: { id: c.id, title: c.title, summary: c.summary, visibility: c.visibility }, lessons: results.map((l) => ({ ...l, done: !!l.done })) };
}

async function lessonFor(env, me, lessonId) {
  const db = env.DB;
  const l = await db.prepare('SELECT id, class_id, title, body_md, pack_id, topic_id, items_json FROM lessons WHERE id = ?').bind(lessonId).first();
  if (!l || !(await canSeeClass(db, me, l.class_id))) throw new HttpError(404, 'no-lesson');
  if (!(await isEnrolled(db, me, l.class_id))) throw new HttpError(403, 'not-enrolled');
  return l;
}

async function lesson(env, me, lessonId) {
  const l = await lessonFor(env, me, lessonId);
  const done = await env.DB.prepare('SELECT completed_at FROM completions WHERE account_id = ? AND lesson_id = ?').bind(me.id, l.id).first();
  return { lesson: { id: l.id, classId: l.class_id, title: l.title, bodyMd: l.body_md, packId: l.pack_id, topicId: l.topic_id, items: l.items_json ? JSON.parse(l.items_json) : [], done: !!done } };
}

async function complete(env, me, lessonId, now) {
  const l = await lessonFor(env, me, lessonId);
  await env.DB.prepare('INSERT OR IGNORE INTO completions (account_id, lesson_id, completed_at) VALUES (?, ?, ?)').bind(me.id, l.id, now).run();
  return { ok: true };
}

// ---------- saves ----------

async function getSave(env, me) {
  const s = await env.DB.prepare('SELECT revision, data, updated_at FROM saves WHERE account_id = ?').bind(me.id).first();
  return s ? { revision: s.revision, data: JSON.parse(s.data), updatedAt: s.updated_at } : { revision: 0, data: null, updatedAt: null };
}

async function putSave(req, env, me, now) {
  const db = env.DB;
  const { baseRevision, data } = await body(req);
  if (!Number.isInteger(baseRevision) || baseRevision < 0) throw new HttpError(400, 'bad-revision');
  if (data === null || typeof data !== 'object' || Array.isArray(data)) throw new HttpError(400, 'bad-data');
  const text = JSON.stringify(data);
  if (new TextEncoder().encode(text).length > MAX_SAVE_BYTES) throw new HttpError(413, 'save-too-big');
  const next = baseRevision + 1;
  // Compare-and-swap in one statement: only writes when the stored revision is
  // still the one the client started from.
  const r = baseRevision === 0
    ? await db.prepare('INSERT OR IGNORE INTO saves (account_id, revision, data, updated_at) VALUES (?, 1, ?, ?)').bind(me.id, text, now).run()
    : await db.prepare('UPDATE saves SET revision = ?, data = ?, updated_at = ? WHERE account_id = ? AND revision = ?').bind(next, text, now, me.id, baseRevision).run();
  if (!r.meta || r.meta.changes !== 1) {
    const cur = await getSave(env, me);
    throw new HttpError(409, 'newer-save-exists', { current: cur });
  }
  await db.prepare('INSERT OR IGNORE INTO save_history (account_id, revision, data, updated_at) VALUES (?, ?, ?, ?)').bind(me.id, next, text, now).run();
  return { revision: next, updatedAt: now };
}

// ---------- admin ----------

async function adminAccounts(env, me) {
  if (me.role !== 'owner' && me.role !== 'admin') throw new HttpError(403, 'not-admin');
  // Deliberately no saves, completions, enrollments or lesson data here.
  const { results } = await env.DB.prepare('SELECT id, email, role, created_at FROM accounts ORDER BY created_at').all();
  return { accounts: results.map((a) => ({ id: a.id, email: maskEmail(a.email), role: a.role, createdAt: a.created_at })) };
}

async function adminGrant(req, env, me, now) {
  if (me.role !== 'owner') throw new HttpError(403, 'owner-only');
  const { accountId, role } = await body(req);
  if (role !== 'admin' && role !== 'member') throw new HttpError(400, 'bad-role');
  const target = await env.DB.prepare('SELECT id, role FROM accounts WHERE id = ?').bind(accountId ?? '').first();
  if (!target) throw new HttpError(404, 'no-account');
  if (target.role === 'owner') throw new HttpError(409, 'owner-is-fixed');
  await env.DB.prepare('UPDATE accounts SET role = ?, role_granted_by = ?, role_granted_at = ? WHERE id = ?').bind(role, me.id, now, target.id).run();
  return { ok: true, accountId: target.id, role };
}

// ---------- router ----------

export async function handle(req, env, now = Date.now()) {
  const cors = corsFor(req, env);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const { pathname } = new URL(req.url);
  const p = pathname.replace(/\/+$/, '') || '/';
  let m;
  try {
    if (p === '/v1/health' && req.method === 'GET') return json(200, { ok: true, mail: env.MAIL_MODE ?? 'off' }, cors);
    if (p === '/v1/auth/start' && req.method === 'POST') return json(200, await startSignIn(req, env, now), cors);
    if (p === '/v1/auth/verify' && req.method === 'POST') return json(200, await verifySignIn(req, env, now), cors);

    const me = await auth(req, env, now);
    if (p === '/v1/me' && req.method === 'GET') return json(200, { account: { id: me.id, email: me.email, role: me.role } }, cors);
    if (p === '/v1/auth/signout' && req.method === 'POST') {
      await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(me.token_hash).run();
      return json(200, { ok: true }, cors);
    }
    if (p === '/v1/classes' && req.method === 'GET') return json(200, await listClasses(env, me), cors);
    if ((m = /^\/v1\/classes\/([\w-]{1,64})\/enroll$/.exec(p)) && req.method === 'POST') return json(200, await enroll(env, me, m[1], now), cors);
    if ((m = /^\/v1\/classes\/([\w-]{1,64})$/.exec(p)) && req.method === 'GET') return json(200, await classDetail(env, me, m[1]), cors);
    if ((m = /^\/v1\/lessons\/([\w-]{1,64})$/.exec(p)) && req.method === 'GET') return json(200, await lesson(env, me, m[1]), cors);
    if ((m = /^\/v1\/lessons\/([\w-]{1,64})\/complete$/.exec(p)) && req.method === 'POST') return json(200, await complete(env, me, m[1], now), cors);
    if (p === '/v1/saves' && req.method === 'GET') return json(200, await getSave(env, me), cors);
    if (p === '/v1/saves' && req.method === 'PUT') return json(200, await putSave(req, env, me, now), cors);
    if (p === '/v1/admin/accounts' && req.method === 'GET') return json(200, await adminAccounts(env, me), cors);
    if (p === '/v1/admin/grant' && req.method === 'POST') return json(200, await adminGrant(req, env, me, now), cors);
    return json(404, { error: 'not-found' }, cors);
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.code, ...(e.extra ?? {}) }, cors);
    console.error('unhandled', e?.message);
    return json(500, { error: 'server' }, cors);
  }
}

// Same Worker serves the web app (Expo web export in ../dist) and the API.
// Only /v1/* reaches handle(); everything else is a static asset with SPA fallback.
export default {
  fetch: (req, env) => {
    const { pathname } = new URL(req.url);
    if (pathname.startsWith('/v1/') || !env.ASSETS) return handle(req, env);
    return env.ASSETS.fetch(req);
  },
};
