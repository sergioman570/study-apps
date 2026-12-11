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
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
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
      await db.prepare('UPDATE owner_vault SET owner_account_id = ? WHERE owner_account_id IS NULL').bind(acct.id).run();
      // The owner starts enrolled in every class loaded for them.
      await db.prepare("INSERT OR IGNORE INTO enrollments (account_id, class_id, created_at) SELECT ?, id, ? FROM classes WHERE visibility = 'private' AND owner_account_id = ?").bind(acct.id, now, acct.id).run();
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
    'SELECT a.id, a.email, a.role, s.expires_at, s.token_hash, f.suspended_at FROM sessions s JOIN accounts a ON a.id = s.account_id LEFT JOIN account_flags f ON f.account_id = a.id WHERE s.token_hash = ?',
  ).bind(await sha256Hex(m[1])).first();
  if (!row || now > row.expires_at) throw new HttpError(401, 'signed-out');
  if (row.suspended_at && row.role !== 'owner') throw new HttpError(403, 'suspended');
  return row;
}

// ---------- profile ----------

const LEVELS = ['highschool', 'college', 'university', 'other'];
const clip = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

async function getProfile(db, me) {
  const p = await db.prepare('SELECT display_name, school, program, level, updated_at FROM profiles WHERE account_id = ?').bind(me.id).first();
  return p ? { displayName: p.display_name ?? '', school: p.school ?? '', program: p.program ?? '', level: p.level ?? '', updatedAt: p.updated_at } : null;
}

async function putProfile(req, env, me, now) {
  const b = await body(req);
  const level = LEVELS.includes(b.level) ? b.level : '';
  await env.DB.prepare(`INSERT INTO profiles (account_id, display_name, school, program, level, updated_at) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(account_id) DO UPDATE SET display_name = excluded.display_name, school = excluded.school, program = excluded.program, level = excluded.level, updated_at = excluded.updated_at`)
    .bind(me.id, clip(b.displayName, 60), clip(b.school, 120), clip(b.program, 120), level, now).run();
  return { profile: await getProfile(env.DB, me) };
}

// ---------- classes / lessons ----------

const isStaff = (me) => me.role === 'owner' || me.role === 'admin';

const CLASS_COLS = `c.id, c.title, c.summary, c.visibility, c.owner_account_id, c.position,
  COALESCE(m.access, 'public') AS access, m.join_code, m.subject, m.family, m.level, m.tags,
  COALESCE(m.status, 'CLEARED') AS status, m.icon, COALESCE(m.item_count, 0) AS itemCount`;

/** Who can see a class at all (list it, open it after enrolling). */
function visible(c, me, enrolled) {
  if (c.visibility === 'private') return c.owner_account_id === me.id; // private + personal = their owner only, admins included
  if (c.access === 'draft') return isStaff(me);
  if (c.access === 'code') return enrolled || isStaff(me);
  return true;
}

async function loadClass(db, classId) {
  return db.prepare(`SELECT ${CLASS_COLS} FROM classes c LEFT JOIN class_meta m ON m.class_id = c.id WHERE c.id = ?`).bind(classId).first();
}

async function isEnrolled(db, me, classId) {
  return !!(await db.prepare('SELECT 1 AS x FROM enrollments WHERE account_id = ? AND class_id = ?').bind(me.id, classId).first());
}

async function canSeeClass(db, me, classId) {
  const c = await loadClass(db, classId);
  if (!c) return null;
  return visible(c, me, await isEnrolled(db, me, classId)) ? c : null;
}

function publicClass(c, me) {
  return {
    id: c.id, title: c.title, summary: c.summary, visibility: c.visibility, access: c.access,
    subject: c.subject ?? '', family: c.family ?? '', level: c.level ?? '', tags: c.tags ?? '', status: c.status, icon: c.icon ?? '',
    itemCount: c.itemCount, mine: c.visibility === 'private' && c.owner_account_id === me.id,
    ...(me.role === 'owner' && c.join_code ? { joinCode: c.join_code } : {}),
  };
}

async function listClasses(env, me) {
  const { results } = await env.DB.prepare(`
    SELECT ${CLASS_COLS},
      (SELECT COUNT(*) FROM lessons l WHERE l.class_id = c.id) AS lessonCount,
      (SELECT COUNT(*) FROM completions k JOIN lessons l2 ON l2.id = k.lesson_id WHERE l2.class_id = c.id AND k.account_id = ?1) AS doneCount,
      EXISTS(SELECT 1 FROM enrollments e WHERE e.class_id = c.id AND e.account_id = ?1) AS enrolled
    FROM classes c LEFT JOIN class_meta m ON m.class_id = c.id
    WHERE c.visibility = 'shared' OR c.owner_account_id = ?1
    ORDER BY c.position, c.title`).bind(me.id).all();
  return {
    classes: results.filter((c) => visible(c, me, !!c.enrolled))
      .map((c) => ({ ...publicClass(c, me), lessonCount: c.lessonCount, doneCount: c.doneCount, enrolled: !!c.enrolled })),
  };
}

async function enroll(env, me, classId, now) {
  const c = await canSeeClass(env.DB, me, classId);
  if (!c) throw new HttpError(404, 'no-class');
  await env.DB.prepare('INSERT OR IGNORE INTO enrollments (account_id, class_id, created_at) VALUES (?, ?, ?)').bind(me.id, classId, now).run();
  return { ok: true };
}

async function joinByCode(req, env, me, now) {
  const { code } = await body(req);
  const k = typeof code === 'string' ? code.trim().toUpperCase() : '';
  if (!/^[A-Z0-9]{4,12}$/.test(k)) throw new HttpError(400, 'bad-join-code');
  if (!(await hit(env.DB, `join:${me.id}`, 3600, 20, now))) throw new HttpError(429, 'too-many-joins');
  const m = await env.DB.prepare("SELECT class_id FROM class_meta WHERE join_code = ? AND access IN ('code','public')").bind(k).first();
  if (!m) throw new HttpError(404, 'no-join-code');
  await env.DB.prepare('INSERT OR IGNORE INTO enrollments (account_id, class_id, created_at) VALUES (?, ?, ?)').bind(me.id, m.class_id, now).run();
  return { ok: true, classId: m.class_id };
}

async function unenroll(env, me, classId) {
  // Leaving a class keeps completions, so re-joining restores progress.
  await env.DB.prepare('DELETE FROM enrollments WHERE account_id = ? AND class_id = ?').bind(me.id, classId).run();
  return { ok: true };
}

async function classDetail(env, me, classId) {
  const db = env.DB;
  const c = await canSeeClass(db, me, classId);
  if (!c) throw new HttpError(404, 'no-class');
  if (!(await isEnrolled(db, me, classId))) throw new HttpError(403, 'not-enrolled');
  const { results } = await db.prepare(`
    SELECT l.id, l.title, l.position, l.pack_id AS packId, l.topic_id AS topicId,
      COALESCE(json_array_length(l.items_json), 0) AS itemCount,
      EXISTS(SELECT 1 FROM completions k WHERE k.lesson_id = l.id AND k.account_id = ?2) AS done
    FROM lessons l WHERE l.class_id = ?1 ORDER BY l.position`).bind(classId, me.id).all();
  return { class: publicClass(c, me), lessons: results.map((l) => ({ ...l, done: !!l.done })) };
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
  const { results: sib } = await env.DB.prepare('SELECT id FROM lessons WHERE class_id = ? ORDER BY position').bind(l.class_id).all();
  const at = sib.findIndex((s) => s.id === l.id);
  return {
    lesson: {
      id: l.id, classId: l.class_id, title: l.title, bodyMd: l.body_md, packId: l.pack_id, topicId: l.topic_id,
      items: l.items_json ? JSON.parse(l.items_json) : [], done: !!done,
      prevId: at > 0 ? sib[at - 1].id : null, nextId: at >= 0 && at < sib.length - 1 ? sib[at + 1].id : null,
    },
  };
}

async function complete(env, me, lessonId, now) {
  const l = await lessonFor(env, me, lessonId);
  await env.DB.prepare('INSERT OR IGNORE INTO completions (account_id, lesson_id, completed_at) VALUES (?, ?, ?)').bind(me.id, l.id, now).run();
  return { ok: true };
}

// ---------- learners' own classes ----------

const MAX_OWN_CLASSES = 60, MAX_OWN_LESSONS = 300, MAX_ITEMS = 200;

function cleanItems(items) {
  if (items === undefined) return [];
  if (!Array.isArray(items) || items.length > MAX_ITEMS) throw new HttpError(400, 'bad-items');
  return items.map((it, n) => {
    const id = `u${n + 1}`;
    if (it?.type === 'card') {
      const front = clip(it.front, 500), back = clip(it.back, 2000);
      if (!front || !back) throw new HttpError(400, 'bad-items');
      return { id, type: 'card', front, back };
    }
    if (it?.type === 'tf') {
      if (!clip(it.q, 500) || typeof it.answer !== 'boolean') throw new HttpError(400, 'bad-items');
      return { id, type: 'tf', q: clip(it.q, 500), answer: it.answer, explain: clip(it.explain, 1000) || undefined };
    }
    if (it?.type === 'mc') {
      const options = Array.isArray(it.options) ? it.options.map((o) => clip(o, 300)).filter(Boolean).slice(0, 6) : [];
      if (!clip(it.q, 500) || options.length < 2 || !Number.isInteger(it.answer) || it.answer < 0 || it.answer >= options.length) throw new HttpError(400, 'bad-items');
      return { id, type: 'mc', q: clip(it.q, 500), options, answer: it.answer, explain: clip(it.explain, 1000) || undefined };
    }
    throw new HttpError(400, 'bad-items');
  });
}

async function createOwnClass(req, env, me, now) {
  const b = await body(req);
  const title = clip(b.title, 80);
  if (!title) throw new HttpError(400, 'bad-title');
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM classes WHERE visibility = 'private' AND owner_account_id = ?").bind(me.id).first();
  if (n.n >= MAX_OWN_CLASSES) throw new HttpError(429, 'too-many-classes');
  const id = newId('my').slice(0, 40);
  await env.DB.prepare("INSERT INTO classes (id, title, summary, visibility, owner_account_id, position) VALUES (?, ?, ?, 'private', ?, 500)")
    .bind(id, title, clip(b.summary, 300), me.id).run();
  await env.DB.prepare("INSERT INTO class_meta (class_id, access, subject, level, tags, status, icon, created_by, created_at) VALUES (?, 'personal', ?, ?, ?, 'CLEARED', ?, ?, ?)")
    .bind(id, clip(b.subject, 60), LEVELS.includes(b.level) ? b.level : '', clip(b.tags, 200), clip(b.icon, 40), me.id, now).run();
  await env.DB.prepare('INSERT OR IGNORE INTO enrollments (account_id, class_id, created_at) VALUES (?, ?, ?)').bind(me.id, id, now).run();
  return { classId: id };
}

async function ownClass(db, me, classId) {
  const c = await loadClass(db, classId);
  if (!c || c.visibility !== 'private' || c.owner_account_id !== me.id) throw new HttpError(404, 'no-class');
  return c;
}

async function addOwnLesson(req, env, me, classId) {
  await ownClass(env.DB, me, classId);
  const b = await body(req);
  const title = clip(b.title, 120);
  if (!title) throw new HttpError(400, 'bad-title');
  const items = cleanItems(b.items);
  const cnt = await env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(MAX(position), 0) AS p FROM lessons WHERE class_id = ?').bind(classId).first();
  if (cnt.n >= MAX_OWN_LESSONS) throw new HttpError(429, 'too-many-lessons');
  const id = `${classId}-${newId('l').slice(-10)}`;
  await env.DB.prepare('INSERT INTO lessons (id, class_id, position, title, body_md, items_json) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, classId, cnt.p + 1, title, clip(b.bodyMd, 20000), items.length ? JSON.stringify(items) : null).run();
  await bumpCount(env.DB, classId);
  return { lessonId: id };
}

async function editOwnLesson(req, env, me, lessonId) {
  const l = await env.DB.prepare('SELECT id, class_id FROM lessons WHERE id = ?').bind(lessonId).first();
  if (!l) throw new HttpError(404, 'no-lesson');
  await ownClass(env.DB, me, l.class_id);
  const b = await body(req);
  const title = clip(b.title, 120);
  if (!title) throw new HttpError(400, 'bad-title');
  const items = cleanItems(b.items);
  await env.DB.prepare('UPDATE lessons SET title = ?, body_md = ?, items_json = ? WHERE id = ?')
    .bind(title, clip(b.bodyMd, 20000), items.length ? JSON.stringify(items) : null, l.id).run();
  await bumpCount(env.DB, l.class_id);
  return { ok: true };
}

async function bumpCount(db, classId) {
  await db.prepare('UPDATE class_meta SET item_count = (SELECT COALESCE(SUM(json_array_length(items_json)), 0) FROM lessons WHERE class_id = ?1) WHERE class_id = ?1').bind(classId).run();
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
  // Manager view: who, role, when they joined, when they last signed in, open tickets.
  // Deliberately no saves, completions, enrollments, grades, planner or lesson data here.
  // Admins see masked emails; only the owner sees full emails (to reach people about tickets).
  const { results } = await env.DB.prepare(`SELECT a.id, a.email, a.role, a.created_at, p.display_name, p.school, p.program, f.suspended_at,
      (SELECT MAX(created_at) FROM sessions s WHERE s.account_id = a.id) AS last_seen,
      (SELECT COUNT(*) FROM enrollments e WHERE e.account_id = a.id) AS classes,
      (SELECT COUNT(*) FROM tickets t WHERE t.account_id = a.id AND t.status != 'done') AS open_tickets
    FROM accounts a LEFT JOIN profiles p ON p.account_id = a.id LEFT JOIN account_flags f ON f.account_id = a.id ORDER BY a.created_at DESC`).all();
  return { accounts: results.map((a) => cardOut(a, me)) };
}

const cardOut = (a, me) => ({ id: a.id, name: a.display_name || '', email: me.role === 'owner' ? a.email : maskEmail(a.email), role: a.role, school: a.school || '', program: a.program || '', createdAt: a.created_at, lastSeenAt: a.last_seen ?? null, classCount: a.classes ?? 0, openTickets: a.open_tickets ?? 0, suspended: !!a.suspended_at });

/** One account's contact card: profile, class names, tickets, staff note. Never saves, progress, grades or planner. */
async function adminAccountDetail(env, me, id) {
  if (me.role !== 'owner' && me.role !== 'admin') throw new HttpError(403, 'not-admin');
  const a = await env.DB.prepare(`SELECT a.id, a.email, a.role, a.created_at, p.display_name, p.school, p.program, f.suspended_at, f.note,
      (SELECT MAX(created_at) FROM sessions s WHERE s.account_id = a.id) AS last_seen,
      (SELECT COUNT(*) FROM sessions s WHERE s.account_id = a.id AND s.expires_at > ?) AS devices,
      (SELECT COUNT(*) FROM enrollments e WHERE e.account_id = a.id) AS classes,
      (SELECT COUNT(*) FROM tickets t WHERE t.account_id = a.id AND t.status != 'done') AS open_tickets
    FROM accounts a LEFT JOIN profiles p ON p.account_id = a.id LEFT JOIN account_flags f ON f.account_id = a.id WHERE a.id = ?`).bind(Date.now(), id).first();
  if (!a) throw new HttpError(404, 'no-account');
  const { results: cls } = await env.DB.prepare(`SELECT c.id, c.title, m.subject, m.access FROM enrollments e JOIN classes c ON c.id = e.class_id LEFT JOIN class_meta m ON m.class_id = c.id WHERE e.account_id = ? ORDER BY e.created_at`).bind(id).all();
  const { results: tk } = await env.DB.prepare('SELECT * FROM tickets WHERE account_id = ? ORDER BY created_at DESC LIMIT 50').bind(id).all();
  return { account: { ...cardOut(a, me), devices: a.devices ?? 0, note: me.role === 'owner' ? a.note ?? '' : undefined },
    classes: cls.map((c) => ({ id: c.id, title: c.title, code: /^[A-Z]{3}\d{4}$/.test(c.subject ?? '') ? c.subject : '', personal: c.access === 'personal' })),
    tickets: tk.map((t) => ticketOut(t)) };
}

/** Owner: suspend / restore an account, keep a staff note, or sign it out everywhere. */
async function adminAccountAction(req, env, me, id, now) {
  const b = (await body(req)) ?? {};
  const target = await env.DB.prepare('SELECT id, role FROM accounts WHERE id = ?').bind(id).first();
  if (!target) throw new HttpError(404, 'no-account');
  if (b.action === 'signout') {
    if (me.role !== 'owner' && me.role !== 'admin') throw new HttpError(403, 'not-admin');
    if (target.role === 'owner' && me.id !== target.id) throw new HttpError(409, 'owner-is-fixed');
    await env.DB.prepare('DELETE FROM sessions WHERE account_id = ?').bind(id).run();
    return { ok: true };
  }
  if (me.role !== 'owner') throw new HttpError(403, 'owner-only');
  if (b.action === 'suspend' || b.action === 'restore') {
    if (target.role === 'owner') throw new HttpError(409, 'owner-is-fixed');
    const at = b.action === 'suspend' ? now : null;
    await env.DB.prepare(`INSERT INTO account_flags (account_id, suspended_at, suspended_by, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(account_id) DO UPDATE SET suspended_at = excluded.suspended_at, suspended_by = excluded.suspended_by, updated_at = excluded.updated_at`).bind(id, at, me.id, now).run();
    if (at) await env.DB.prepare('DELETE FROM sessions WHERE account_id = ?').bind(id).run();
    return { ok: true, suspended: !!at };
  }
  if (b.action === 'email') {
    // Recovery: there are no passwords, so the owner can move an account to a new sign-in email.
    if (target.role === 'owner') throw new HttpError(409, 'owner-is-fixed');
    const email = normalizeEmail(b.email);
    if (!email) throw new HttpError(400, 'bad-email');
    if (await env.DB.prepare('SELECT 1 FROM accounts WHERE email = ? AND id != ?').bind(email, id).first()) throw new HttpError(409, 'email-taken');
    await env.DB.prepare('UPDATE accounts SET email = ? WHERE id = ?').bind(email, id).run();
    await env.DB.prepare('DELETE FROM sessions WHERE account_id = ?').bind(id).run();
    return { ok: true };
  }
  if (b.action === 'note') {
    await env.DB.prepare(`INSERT INTO account_flags (account_id, note, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(account_id) DO UPDATE SET note = excluded.note, updated_at = excluded.updated_at`).bind(id, clip(b.note, 2000), now).run();
    return { ok: true };
  }
  throw new HttpError(400, 'bad-action');
}

// ---------- support tickets ----------
const TICKET_KINDS = new Set(['idea', 'bug', 'complaint', 'question', 'other']);
const STATUSES = new Set(['open', 'in_progress', 'done']);
const ticketOut = (t, withWho) => ({ id: t.id, kind: t.kind, title: t.title, details: t.details, replyOk: !!t.reply_ok, status: t.status, reply: t.staff_note, appVersion: t.app_version, platform: t.platform, createdAt: t.created_at, updatedAt: t.updated_at, ...(withWho ? { accountId: t.account_id, email: t.email } : {}) });

async function createTicket(req, env, me, now) {
  const b = (await body(req)) ?? {};
  if (b.website) throw new HttpError(400, 'bad-ticket'); // honeypot: people never fill this hidden field
  const kind = TICKET_KINDS.has(b.kind) ? b.kind : null;
  const title = clip(b.title, 120); const details = clip(b.details, 4000);
  if (!kind || title.length < 3 || details.length < 1) throw new HttpError(400, 'bad-ticket');
  const recent = await env.DB.prepare('SELECT SUM(created_at > ?) AS hour, COUNT(*) AS day FROM tickets WHERE account_id = ? AND created_at > ?').bind(now - 3600e3, me.id, now - 864e5).first();
  if ((recent?.hour ?? 0) >= 5 || (recent?.day ?? 0) >= 20) throw new HttpError(429, 'too-many-tickets');
  const id = newId('tkt');
  await env.DB.prepare('INSERT INTO tickets (id, account_id, kind, title, details, reply_ok, app_version, platform, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, me.id, kind, title, details, b.replyOk === false ? 0 : 1, clip(b.appVersion, 40), clip(b.platform, 20), now, now).run();
  return { ticket: ticketOut(await env.DB.prepare('SELECT * FROM tickets WHERE id = ?').bind(id).first()) };
}

async function myTickets(env, me) {
  const { results } = await env.DB.prepare('SELECT * FROM tickets WHERE account_id = ? ORDER BY created_at DESC LIMIT 100').bind(me.id).all();
  return { tickets: results.map((t) => ticketOut(t)) };
}

async function adminTickets(env, me, status) {
  if (me.role !== 'owner' && me.role !== 'admin') throw new HttpError(403, 'not-admin');
  const where = STATUSES.has(status) ? 'WHERE t.status = ?' : '';
  const st = env.DB.prepare(`SELECT t.*, a.email FROM tickets t JOIN accounts a ON a.id = t.account_id ${where} ORDER BY (t.status = 'done'), t.created_at DESC LIMIT 500`);
  const { results } = await (where ? st.bind(status) : st).all();
  return { tickets: results.map((t) => ticketOut({ ...t, email: me.role === 'owner' ? t.email : maskEmail(t.email) }, true)) };
}

async function adminTicketUpdate(req, env, me, id, now) {
  if (me.role !== 'owner' && me.role !== 'admin') throw new HttpError(403, 'not-admin');
  const b = (await body(req)) ?? {};
  const t = await env.DB.prepare('SELECT * FROM tickets WHERE id = ?').bind(id).first();
  if (!t) throw new HttpError(404, 'no-ticket');
  const status = STATUSES.has(b.status) ? b.status : t.status;
  const note = typeof b.reply === 'string' ? clip(b.reply, 2000) : t.staff_note;
  await env.DB.prepare('UPDATE tickets SET status = ?, staff_note = ?, handled_by = ?, updated_at = ? WHERE id = ?').bind(status, note, me.id, now, id).run();
  return { ok: true, id, status, reply: note };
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

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newJoinCode() {
  const b = crypto.getRandomValues(new Uint8Array(6));
  return [...b].map((x) => CODE_CHARS[x % CODE_CHARS.length]).join('');
}

/** Owner only: publish a draft, make a class join-by-code, or pull it back to draft. */
async function adminClassAccess(req, env, me) {
  if (me.role !== 'owner') throw new HttpError(403, 'owner-only');
  const { classId, access, newCode } = await body(req);
  if (!['public', 'code', 'draft'].includes(access)) throw new HttpError(400, 'bad-access');
  const c = await loadClass(env.DB, classId ?? '');
  if (!c || c.visibility !== 'shared') throw new HttpError(404, 'no-class');
  const code = access === 'code' && (newCode || !c.join_code) ? newJoinCode() : c.join_code;
  const status = access === 'draft' ? 'DRAFT' : 'CLEARED';
  await env.DB.prepare(`INSERT INTO class_meta (class_id, access, join_code, status) VALUES (?1, ?2, ?3, ?4)
    ON CONFLICT(class_id) DO UPDATE SET access = ?2, join_code = ?3, status = ?4`).bind(c.id, access, code ?? null, status).run();
  return { ok: true, classId: c.id, access, joinCode: code ?? null, status };
}

/** Owner only: what came over from the owner's Study Hub (cloud backup, private files). */
async function ownerVault(env, me, key) {
  if (me.role !== 'owner') throw new HttpError(403, 'owner-only');
  if (key) {
    const r = await env.DB.prepare('SELECT key, data, source, imported_at FROM owner_vault WHERE key = ? AND owner_account_id = ?').bind(key, me.id).first();
    if (!r) throw new HttpError(404, 'no-entry');
    return { entry: { key: r.key, source: r.source, importedAt: r.imported_at, data: r.data } };
  }
  const { results } = await env.DB.prepare('SELECT key, source, imported_at, LENGTH(data) AS size FROM owner_vault WHERE owner_account_id = ? ORDER BY key').bind(me.id).all();
  return { entries: results.map((r) => ({ key: r.key, source: r.source, importedAt: r.imported_at, size: r.size })) };
}

// ---------- planner (per account, never shared) ----------

const KINDS = ['class', 'assignment', 'exam', 'event'];
const MAX_PLANNER = 3000;
const num0 = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const PCOLS = 'id, kind, course, title, at, end_at, repeat, until_at, location, weight, score, out_of, done, notes, ext_id';
const pOut = (r) => ({ id: r.id, kind: r.kind, course: r.course, title: r.title, at: r.at, endAt: r.end_at, repeat: r.repeat, until: r.until_at, location: r.location, weight: r.weight, score: r.score, outOf: r.out_of, done: !!r.done, notes: r.notes, extId: r.ext_id });

function cleanPlan(b) {
  const kind = KINDS.includes(b?.kind) ? b.kind : null;
  const title = clip(b?.title, 140);
  const at = num0(b?.at);
  if (!kind || !title || at === null || at < 0) throw new HttpError(400, 'bad-planner-item');
  const endAt = num0(b.endAt), until = num0(b.until);
  const pct = (v) => { const n = num0(v); return n === null ? null : Math.max(0, Math.min(n, 100000)); };
  return {
    kind, title, at, endAt: endAt !== null && endAt >= at ? endAt : null,
    repeat: b.repeat === 'weekly' ? 'weekly' : '', until: until !== null && until >= at ? until : null,
    course: clip(b.course, 40), location: clip(b.location, 120),
    weight: pct(b.weight), score: pct(b.score), outOf: pct(b.outOf),
    done: b.done ? 1 : 0, notes: clip(b.notes, 2000), extId: clip(b.extId, 120) || null,
  };
}

async function listPlanner(env, me) {
  const { results } = await env.DB.prepare(`SELECT ${PCOLS} FROM planner_items WHERE account_id = ? ORDER BY at`).bind(me.id).all();
  return { items: results.map(pOut) };
}

async function upsertPlan(db, me, x, now, id) {
  if (id) {
    const r = await db.prepare(`UPDATE planner_items SET kind=?, course=?, title=?, at=?, end_at=?, repeat=?, until_at=?, location=?, weight=?, score=?, out_of=?, done=?, notes=?, updated_at=? WHERE id = ? AND account_id = ?`)
      .bind(x.kind, x.course, x.title, x.at, x.endAt, x.repeat, x.until, x.location, x.weight, x.score, x.outOf, x.done, x.notes, now, id, me.id).run();
    if (!r.meta?.changes) throw new HttpError(404, 'no-item');
    return id;
  }
  if (x.extId) {
    const ex = await db.prepare('SELECT id FROM planner_items WHERE account_id = ? AND ext_id = ?').bind(me.id, x.extId).first();
    if (ex) return upsertPlan(db, me, x, now, ex.id);
  }
  const n = await db.prepare('SELECT COUNT(*) AS n FROM planner_items WHERE account_id = ?').bind(me.id).first();
  if (n.n >= MAX_PLANNER) throw new HttpError(429, 'planner-full');
  const nid = newId('pl');
  await db.prepare(`INSERT INTO planner_items (id, account_id, kind, course, title, at, end_at, repeat, until_at, location, weight, score, out_of, done, notes, ext_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(nid, me.id, x.kind, x.course, x.title, x.at, x.endAt, x.repeat, x.until, x.location, x.weight, x.score, x.outOf, x.done, x.notes, x.extId, now, now).run();
  return nid;
}

async function savePlan(req, env, me, now, id) {
  const x = cleanPlan(await body(req));
  return { id: await upsertPlan(env.DB, me, x, now, id) };
}

async function importPlan(req, env, me, now) {
  const b = await body(req);
  const list = Array.isArray(b?.items) ? b.items.slice(0, 500) : [];
  if (!list.length) throw new HttpError(400, 'no-items');
  const xs = list.map(cleanPlan); // all valid or nothing
  let n = 0;
  for (const x of xs) { await upsertPlan(env.DB, me, x, now); n++; }
  return { imported: n };
}

async function deletePlan(env, me, id) {
  const r = await env.DB.prepare('DELETE FROM planner_items WHERE id = ? AND account_id = ?').bind(id, me.id).run();
  if (!r.meta?.changes) throw new HttpError(404, 'no-item');
  return { ok: true };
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
    if (p === '/v1/me' && req.method === 'GET') return json(200, { account: { id: me.id, email: me.email, role: me.role }, profile: await getProfile(env.DB, me) }, cors);
    if (p === '/v1/me/profile' && req.method === 'PUT') return json(200, await putProfile(req, env, me, now), cors);
    if (p === '/v1/auth/signout' && req.method === 'POST') {
      await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(me.token_hash).run();
      return json(200, { ok: true }, cors);
    }
    if (p === '/v1/classes' && req.method === 'GET') return json(200, await listClasses(env, me), cors);
    if (p === '/v1/classes/join' && req.method === 'POST') return json(200, await joinByCode(req, env, me, now), cors);
    if ((m = /^\/v1\/classes\/([\w-]{1,64})\/enroll$/.exec(p)) && req.method === 'POST') return json(200, await enroll(env, me, m[1], now), cors);
    if ((m = /^\/v1\/classes\/([\w-]{1,64})\/leave$/.exec(p)) && req.method === 'POST') return json(200, await unenroll(env, me, m[1]), cors);
    if (p === '/v1/my/classes' && req.method === 'POST') return json(200, await createOwnClass(req, env, me, now), cors);
    if ((m = /^\/v1\/my\/classes\/([\w-]{1,64})\/lessons$/.exec(p)) && req.method === 'POST') return json(200, await addOwnLesson(req, env, me, m[1]), cors);
    if ((m = /^\/v1\/my\/lessons\/([\w-]{1,80})$/.exec(p)) && req.method === 'PUT') return json(200, await editOwnLesson(req, env, me, m[1]), cors);
    if ((m = /^\/v1\/classes\/([\w-]{1,64})$/.exec(p)) && req.method === 'GET') return json(200, await classDetail(env, me, m[1]), cors);
    if ((m = /^\/v1\/lessons\/([\w-]{1,80})$/.exec(p)) && req.method === 'GET') return json(200, await lesson(env, me, m[1]), cors);
    if ((m = /^\/v1\/lessons\/([\w-]{1,80})\/complete$/.exec(p)) && req.method === 'POST') return json(200, await complete(env, me, m[1], now), cors);
    if (p === '/v1/saves' && req.method === 'GET') return json(200, await getSave(env, me), cors);
    if (p === '/v1/saves' && req.method === 'PUT') return json(200, await putSave(req, env, me, now), cors);
    if (p === '/v1/admin/accounts' && req.method === 'GET') return json(200, await adminAccounts(env, me), cors);
    if ((m = /^\/v1\/admin\/accounts\/(acct_[a-f0-9]{20})$/.exec(p)) && req.method === 'GET') return json(200, await adminAccountDetail(env, me, m[1]), cors);
    if ((m = /^\/v1\/admin\/accounts\/(acct_[a-f0-9]{20})\/action$/.exec(p)) && req.method === 'POST') return json(200, await adminAccountAction(req, env, me, m[1], now), cors);
    if (p === '/v1/admin/grant' && req.method === 'POST') return json(200, await adminGrant(req, env, me, now), cors);
    if (p === '/v1/admin/class-access' && req.method === 'POST') return json(200, await adminClassAccess(req, env, me), cors);
    if (p === '/v1/tickets' && req.method === 'POST') return json(200, await createTicket(req, env, me, now), cors);
    if (p === '/v1/tickets' && req.method === 'GET') return json(200, await myTickets(env, me), cors);
    if (p === '/v1/admin/tickets' && req.method === 'GET') return json(200, await adminTickets(env, me, new URL(req.url).searchParams.get('status')), cors);
    if ((m = /^\/v1\/admin\/tickets\/(tkt_[a-f0-9]{20})$/.exec(p)) && req.method === 'PATCH') return json(200, await adminTicketUpdate(req, env, me, m[1], now), cors);
    if (p === '/v1/planner' && req.method === 'GET') return json(200, await listPlanner(env, me), cors);
    if (p === '/v1/planner' && req.method === 'POST') return json(200, await savePlan(req, env, me, now), cors);
    if (p === '/v1/planner/import' && req.method === 'POST') return json(200, await importPlan(req, env, me, now), cors);
    if ((m = /^\/v1\/planner\/([\w-]{1,64})$/.exec(p)) && req.method === 'PUT') return json(200, await savePlan(req, env, me, now, m[1]), cors);
    if ((m = /^\/v1\/planner\/([\w-]{1,64})$/.exec(p)) && req.method === 'DELETE') return json(200, await deletePlan(env, me, m[1]), cors);
    if (p === '/v1/owner/vault' && req.method === 'GET') return json(200, await ownerVault(env, me), cors);
    if ((m = /^\/v1\/owner\/vault\/([\w.:%-]{1,400})$/.exec(p)) && req.method === 'GET') return json(200, await ownerVault(env, me, decodeURIComponent(m[1])), cors);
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
    if (pathname === '/_sitemap' || pathname.startsWith('/_sitemap/')) return new Response('Not found', { status: 404 });
    return env.ASSETS.fetch(req);
  },
};
