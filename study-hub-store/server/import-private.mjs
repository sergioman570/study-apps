// Owner-private content import. Reads files from a local folder (e.g. the Google
// Drive sync folder), writes SQL to a temp file OUTSIDE the repo, prints a
// summary. Apply with:  npx wrangler d1 execute acelab --remote --file <out.sql>
// Usage: node server/import-private.mjs --class <id> --title "<title>" --out /tmp/x.sql [--md file.md ...] [--quiz bundle.json]
// The class is created private with no owner; the owner's account claims it on
// first sign-in. Nothing here is ever committed or bundled into the app.
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';

const args = process.argv.slice(2);
const get = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const all = (k) => args.flatMap((a, i) => (a === k ? [args[i + 1]] : []));
const classId = get('--class'), title = get('--title'), out = get('--out');
if (!classId || !/^[\w-]{1,48}$/.test(classId) || !title || !out) throw new Error('need --class <id> --title <t> --out <file>');
if (out.includes('/study-apps/') || out.includes('ace-lab-release')) throw new Error('write --out outside the repo');

const q = (s) => (s == null ? 'NULL' : `'${String(s).replaceAll("'", "''")}'`);
const lessons = [];

for (const f of all('--md')) {
  const text = readFileSync(f, 'utf8').replace(/\r/g, '');
  // split on level-2 headings; keep a preamble lesson if there is one
  const parts = text.split(/\n(?=## )/);
  for (const p of parts) {
    const m = /^##\s+(.+)/.exec(p);
    const t = m ? m[1].trim() : basename(f).replace(/\.md$/, '');
    const body = (m ? p.slice(m[0].length) : p).trim();
    if (body.length > 40) lessons.push({ title: t.slice(0, 120), body, items: [] });
  }
}

function normItem(raw, n) {
  const qText = raw.q ?? raw.question ?? raw.prompt ?? raw.stem;
  if (typeof qText !== 'string' || !qText.trim()) return null;
  const type = String(raw.type ?? '').toLowerCase();
  const opts = raw.options ?? raw.choices ?? raw.answers;
  let ans = raw.answer ?? raw.correct ?? raw.correctAnswer ?? raw.correct_index ?? raw.key;
  if (type === 'tf' || type === 'truefalse' || type === 'true_false' || (!opts && (typeof ans === 'boolean' || /^(true|false|t|f)$/i.test(String(ans))))) {
    const b = typeof ans === 'boolean' ? ans : /^(true|t)$/i.test(String(ans));
    return { id: `p${n}`, type: 'tf', q: qText.trim(), answer: b, explain: raw.explain ?? raw.explanation ?? raw.rationale };
  }
  if (!Array.isArray(opts) || opts.length < 2) return null;
  const labels = opts.map((o) => (typeof o === 'string' ? o : o.text ?? o.label ?? String(o)));
  let idx = typeof ans === 'number' ? ans : -1;
  if (idx < 0 && typeof ans === 'string') {
    const L = ans.trim().toUpperCase();
    if (/^[A-H]$/.test(L)) idx = L.charCodeAt(0) - 65;
    else idx = labels.findIndex((x) => x.trim() === ans.trim());
  }
  if (!(idx >= 0 && idx < labels.length)) return null;
  return { id: `p${n}`, type: 'mc', q: qText.trim(), options: labels, answer: idx, explain: raw.explain ?? raw.explanation ?? raw.rationale };
}

const quiz = get('--quiz');
let skipped = 0;
if (quiz) {
  const data = JSON.parse(readFileSync(quiz, 'utf8'));
  const list = Array.isArray(data) ? data : data.items ?? data.questions ?? Object.values(data).find(Array.isArray);
  if (!Array.isArray(list)) throw new Error(`quiz shape not recognised; top-level keys: ${Object.keys(data).join(', ')}`);
  const groups = new Map();
  list.forEach((raw, n) => {
    const it = normItem(raw, n + 1);
    if (!it) { skipped++; return; }
    const g = String(raw.course ?? raw.topic ?? raw.section ?? raw.category ?? 'Practice');
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(it);
  });
  for (const [g, items] of groups) {
    for (let i = 0; i < items.length; i += 25) {
      const chunk = items.slice(i, i + 25);
      const part = items.length > 25 ? ` (${i / 25 + 1})` : '';
      lessons.push({ title: `${g} practice${part}`.slice(0, 120), body: `${chunk.length} practice questions.`, items: chunk });
    }
  }
}

const sql = [`INSERT OR REPLACE INTO classes (id, title, summary, visibility, owner_account_id, position) VALUES (${q(classId)}, ${q(title)}, 'Private. Only the owner account can see this.', 'private', (SELECT id FROM accounts WHERE role = 'owner'), 100);`,
  `DELETE FROM lessons WHERE class_id = ${q(classId)} AND id NOT IN (SELECT lesson_id FROM completions);`];
lessons.forEach((l, i) => {
  sql.push(`INSERT OR REPLACE INTO lessons (id, class_id, position, title, body_md, items_json) VALUES (${q(`${classId}-${i + 1}`)}, ${q(classId)}, ${i + 1}, ${q(l.title)}, ${q(l.body)}, ${l.items.length ? q(JSON.stringify(l.items)) : 'NULL'});`);
});
writeFileSync(out, sql.join('\n') + '\n');
console.log(JSON.stringify({ classId, lessons: lessons.length, questions: lessons.reduce((s, l) => s + l.items.length, 0), skippedQuestions: skipped, titles: lessons.map((l) => l.title) }, null, 1));
