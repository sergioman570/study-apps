// Turns Sam's private exam packs (habitat.curriculum/1 + ace_lab, incl. ace_lab.quiz_set) into
// OWNER-ONLY lessons inside his private course classes (my-cst8207, my-cst8182, my-cst8202).
// The packs are Brightspace-derived, so this script never writes inside the repo and the
// classes it touches stay access 'personal' (owner only). Nothing here is shared or public.
//
// Each lesson carries a small meta header in body_md: <!--acelab {json}--> which the app reads
// for REAL / HELP / MOCK badges, the quiz-set links (Real ↔ Help ↔ Practice another mock),
// time trials, Start Here paths and lesson links from the help panel.
//
// Usage: node server/gen-exam-packs.mjs --out <file.sql> <pack.json> [...]
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

const h = (s) => createHash('sha1').update(String(s)).digest('hex').slice(0, 10);
const q = (s) => (s == null ? 'NULL' : `'${String(s).replaceAll("'", "''")}'`);
const BANNED = /MAT\s*-?\s*8002/i;
const COURSES = { CST8207: 'my-cst8207', CST8182: 'my-cst8182', CST8202: 'my-cst8202', ENL1004: 'my-enl1004', DSN2003: 'my-dsn2003' };
const CHUNK = 60000;
const TRIAL = { CST8207: 90, CST8182: 100, CST8202: 90 }; // seconds per question when Sam starts a time trial
// Import order from the builder handoff: real quizzes first, then help, mocks, finals, extras.
const KIND_ORDER = ['REALQUIZ', 'HELPQUIZ', 'MOCKQUIZ', 'FINAL', 'SCRIPTING', 'SUBNET-MEGA'];

export const appLessonId = (classId, packLessonId) => `${classId}-x-${h(packLessonId)}`;
const kindOf = (packId) => KIND_ORDER.find((k) => packId.includes(`-${k}-`)) ?? 'OTHER';
const courseOf = (packId) => packId.match(/(?:^|-)([A-Z]{3}\d{4})-/)?.[1];

function chartsMd(charts) {
  const out = [];
  for (const ch of charts ?? []) {
    if (ch?.type !== 'table' || !Array.isArray(ch.columns) || !Array.isArray(ch.rows)) continue;
    out.push(`**${ch.title ?? 'Chart'}**`, `| ${ch.columns.join(' | ')} |`, `|${ch.columns.map(() => '---').join('|')}|`);
    for (const r of ch.rows) out.push(`| ${r.map((x) => String(x ?? '')).join(' | ')} |`);
    out.push('');
  }
  return out.length ? `\n\n## Charts\n${out.join('\n')}` : '';
}

function itemsFor(l, a, mapRef) {
  const items = [];
  const drill = l.drill?.kind === 'quiz' ? l.drill.items ?? [] : [];
  drill.forEach((it, n) => {
    if (!Array.isArray(it.choices) || !Number.isInteger(it.answer) || it.choices[it.answer] === undefined) return;
    const x = { id: h(`${l.lesson_id}#${n}#${it.prompt}`), type: 'mc', q: it.prompt, options: it.choices, answer: it.answer };
    if (it.why) x.explain = it.why;
    if (it.hint) x.hint = it.hint;
    if (it.help_markdown) x.help = it.help_markdown;
    if (it.help?.wrong && typeof it.help.wrong === 'object') x.wrong = it.help.wrong;
    const ref = it.help?.lesson_id ?? it.lesson_id;
    if (ref && mapRef(ref)) x.ref = mapRef(ref);
    if (Number.isInteger(it.qnum)) x.qnum = it.qnum;
    if (Number.isInteger(it.from_q)) x.fromQ = it.from_q;
    items.push(x);
  });
  for (const it of a.extra_items ?? []) {
    if (it.type === 'tf' && typeof it.answer === 'boolean') items.push({ id: h(`${l.lesson_id}#tf#${it.prompt}`), type: 'tf', q: it.prompt, answer: it.answer, explain: it.why });
    if (it.type === 'input' && Array.isArray(it.accept) && it.accept.length) items.push({ id: h(`${l.lesson_id}#in#${it.prompt}`), type: 'input', q: it.prompt, accept: it.accept, explain: it.why });
    if (it.type === 'open' && it.answer) items.push({ id: h(`${l.lesson_id}#op#${it.prompt}`), type: 'open', q: it.prompt, answer: String(it.answer), explain: it.why });
  }
  for (const c of a.cards ?? []) if (c.front && c.back) items.push({ id: h(`${l.lesson_id}#card#${c.front}`), type: 'card', front: c.front, back: c.back });
  return items;
}

export function convertExamPacks(packs) {
  const report = { lessons: 0, items: 0, skipped: [], perClass: {} };
  const byClass = new Map(); // classId -> { course, entries: [{kind, l, a}] }
  const sorted = [...packs].sort((x, y) => KIND_ORDER.indexOf(kindOf(x.pack_id ?? '')) - KIND_ORDER.indexOf(kindOf(y.pack_id ?? '')));
  for (const p of sorted) {
    const course = courseOf(p.pack_id ?? '');
    const classId = course && COURSES[course];
    if (p.format !== 'habitat.curriculum/1' || !classId) { report.skipped.push(`${p.pack_id ?? '?'}: not an exam pack for a known course`); continue; }
    if (!byClass.has(classId)) byClass.set(classId, { course, entries: [] });
    const retired = new Set(p.retired_lesson_ids ?? []);
    for (const l of p.lessons ?? []) {
      const why = BANNED.test(JSON.stringify(l)) ? 'MAT8002' : retired.has(l.lesson_id) ? 'retired' : !l.lesson_id || !l.title ? 'no id/title' : '';
      if (why) { report.skipped.push(`${l.lesson_id}: ${why}`); continue; }
      byClass.get(classId).entries.push({ kind: kindOf(p.pack_id), l, a: l.ace_lab ?? {} });
    }
  }

  const lessons = []; // { id, classId, position, title, body, items }
  for (const [classId, { course, entries }] of byClass) {
    const known = new Set(entries.map((e) => e.l.lesson_id));
    const mapRef = (pid) => (known.has(pid) ? appLessonId(classId, pid) : null);
    // Quiz sets: real first, then help, then mocks by version.
    const roleRank = { real: 0, help: 1, mock: 2 };
    const sets = new Map();
    for (const e of entries) {
      const qs = e.a.quiz_set;
      if (!qs?.set_id) continue;
      if (!sets.has(qs.set_id)) sets.set(qs.set_id, []);
      sets.get(qs.set_id).push(e);
    }
    const quizEntries = [...sets.keys()].sort().flatMap((sid) => sets.get(sid).sort((x, y) => (roleRank[x.a.quiz_set.role] ?? 3) - (roleRank[y.a.quiz_set.role] ?? 3) || (x.a.quiz_set.version ?? 0) - (y.a.quiz_set.version ?? 0)));
    const rest = entries.filter((e) => !e.a.quiz_set);
    const cheat = rest.filter((e) => /cheat sheet/i.test(e.l.title));
    const ordered = [...quizEntries, ...rest.filter((e) => !cheat.includes(e)), ...cheat];

    const built = ordered.map((e) => {
      const { l, a } = e;
      const qs = a.quiz_set;
      const meta = { v: 1 };
      if (qs) {
        const role = qs.role === 'real' ? 'real' : qs.role === 'help' ? 'help' : 'mock';
        meta.badge = role.toUpperCase();
        meta.quizSet = {
          id: qs.set_id, title: qs.set_title ?? qs.set_id, role, version: qs.version ?? null, count: qs.question_count ?? null,
          real: mapRef(qs.real_lesson_id), help: mapRef(qs.help_lesson_id), mocks: (qs.mock_lesson_ids ?? []).map(mapRef).filter(Boolean),
        };
      } else if (a.status && a.status !== 'CLEARED') meta.badge = 'PREP';
      const gm = a.game_mode;
      if (gm?.type === 'time_trial') meta.timer = { perItem: Number(gm.seconds_per_item) || TRIAL[course] || 90, goal: Number(gm.goal_pct) || null, auto: true };
      else meta.timer = { perItem: TRIAL[course] ?? 90, goal: null, auto: false };
      if (gm?.type === 'spot_the_mistake') meta.game = 'spot_the_mistake';
      const src = (l.sources ?? []).map((s) => `- [${s.title}](${s.url})`).join('\n');
      const body = `<!--acelab ${JSON.stringify(meta)}-->\n${l.content ?? ''}${chartsMd(a.charts)}${src ? `\n\n**Sources**\n${src}` : ''}`;
      return { id: appLessonId(classId, l.lesson_id), classId, title: l.title, body, items: itemsFor(l, a, mapRef), kind: e.kind, qs };
    });

    // Start Here: one path per course, built from what was imported.
    const reals = built.filter((b) => b.qs?.role === 'real');
    const plan = built.find((b) => b.kind === 'FINAL');
    const finals = built.filter((b) => b.kind === 'FINAL' && b !== plan && !/cheat sheet|mock exam/i.test(b.title));
    const mockExam = built.find((b) => /mock exam|final boss/i.test(b.title));
    const extras = built.filter((b) => b.kind === 'SCRIPTING' || b.kind === 'SUBNET-MEGA');
    const cheatB = built.filter((b) => /cheat sheet/i.test(b.title));
    const links = [
      ...(plan ? [{ title: plan.title, id: plan.id, note: 'Start here: the game plan and the easiest marks' }] : []),
      ...reals.map((r) => ({ title: r.qs.set_title ?? r.title, id: r.id, note: `REAL quiz · ${r.qs.question_count ?? r.items.length} questions · then Help mode and mocks` })),
      ...finals.map((f) => ({ title: f.title, id: f.id, note: `${f.items.length} practice items` })),
      ...extras.map((f) => ({ title: f.title, id: f.id, note: f.kind === 'SCRIPTING' ? 'Scripting from zero' : 'Subnetting mega-pack' })),
      ...(mockExam ? [{ title: mockExam.title, id: mockExam.id, note: 'Full mock: do it timed' }] : []),
      ...cheatB.map((f) => ({ title: f.title, id: f.id, note: 'Night before' })),
    ];
    const start = links.length ? [{
      id: `${classId}-x-start`, classId, title: `Start here: ${course} final prep path`, items: [],
      body: `<!--acelab ${JSON.stringify({ v: 1, badge: 'START', links })}-->\n# ${course} final prep — your path\nWork top to bottom. Real quizzes first (exact copies), then **Help mode** on the ones you miss, then **Practice another mock** until you score 80%+. Every quiz works offline once opened.`,
    }] : [];

    const all = [...start, ...built];
    all.forEach((b, i) => { b.position = -1000 + i; });
    lessons.push(...all);
    report.perClass[classId] = { lessons: all.length, items: all.reduce((n, b) => n + b.items.length, 0) };
  }
  report.lessons = lessons.length; report.items = lessons.reduce((n, b) => n + b.items.length, 0);
  return { lessons, report };
}

// D1 caps one statement at 100 KB: split long text into ~60 KB parts, never inside a surrogate pair.
export function splitChunks(text, size = CHUNK) {
  const parts = [];
  for (let i = 0; text && i < text.length;) {
    let end = Math.min(text.length, i + size);
    if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1])) end--; // never split an emoji
    parts.push(text.slice(i, end)); i = end;
  }
  return parts;
}

export function examSql(lessons) {
  const sql = ['-- Generated by gen-exam-packs.mjs. OWNER-ONLY exam prep; never commit this file.'];
  const classes = new Set();
  for (const l of lessons) {
    classes.add(l.classId);
    // D1 caps one statement at 100 KB, so big item lists go in as the first chunk + appended chunks.
    const json = l.items.length ? JSON.stringify(l.items) : null;
    const parts = splitChunks(json);
    sql.push(`INSERT INTO lessons (id, class_id, position, title, body_md, items_json) SELECT ${q(l.id)}, ${q(l.classId)}, ${l.position}, ${q(l.title)}, ${q(l.body)}, ${json ? q(parts[0]) : 'NULL'} WHERE EXISTS (SELECT 1 FROM class_meta WHERE class_id = ${q(l.classId)} AND access = 'personal') ON CONFLICT(id) DO UPDATE SET position = excluded.position, title = excluded.title, body_md = excluded.body_md, items_json = excluded.items_json;`);
    for (const part of parts.slice(1)) sql.push(`UPDATE lessons SET items_json = items_json || ${q(part)} WHERE id = ${q(l.id)};`);
  }
  for (const c of classes) sql.push(`UPDATE class_meta SET item_count = (SELECT COALESCE(SUM(json_array_length(items_json)), 0) FROM lessons WHERE class_id = ${q(c)} AND items_json IS NOT NULL) WHERE class_id = ${q(c)};`);
  return sql.join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const oi = args.indexOf('--out');
  const out = oi >= 0 ? args.splice(oi, 2)[1] : null;
  if (!out || !args.length) throw new Error('usage: gen-exam-packs.mjs --out <file.sql> <pack.json>...');
  if (resolve(out).includes('/study-apps/')) throw new Error('write --out outside the repo');
  const { lessons, report } = convertExamPacks(args.map((f) => JSON.parse(readFileSync(f, 'utf8'))));
  writeFileSync(out, examSql(lessons));
  console.log(JSON.stringify({ ...report, skipped: report.skipped.length, skippedWhy: report.skipped.slice(0, 20) }, null, 1));
}
