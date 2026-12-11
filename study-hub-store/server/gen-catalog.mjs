// Builds Ace Lab classes from a Study Hub checkout. Writes SQL OUTSIDE this
// (public) repo; release.sh applies it. Nothing generated here is committed.
//   node server/gen-catalog.mjs --studyhub /path/to/study-hub-live --out ~/AceLab-Backups/catalog.sql
// Classes:
//   public  : GENERAL Study Hub packs that passed Study Hub's check (cyber, careers, certs, IT games)
//   code    : CST course practice banks (join with a code the owner shares)
//   private : the owner's own Study Hub courses (net/linux/win lessons). Owner only.
// Rails: KB_* (DOUBT), NEWS_* (dated), math/ and anything MAT8002 are never read.
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';

const h = (x) => createHash('sha1').update(x).digest('hex').slice(0, 10);

const require = createRequire(import.meta.url);
const loadCourse = require('./lib/load-course.cjs');

const args = process.argv.slice(2);
const get = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const root = get('--studyhub'), out = get('--out');
if (!root || !out) throw new Error('need --studyhub <dir> --out <file.sql>');
if (resolve(out).includes('/study-apps/') || resolve(out).includes('ace-lab-release')) throw new Error('write --out outside the repo');

const BANNED = /MAT8002|mat8002/;
const PERSONAL = /\bSam\b|full marks|midterm[^.]{0,30}\d+(\.\d+)?\s*\/\s*\d+|\bmy (grade|mark)s?\b|\bGPA\b/i;

// ---------- html -> the app's markdown ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ', rarr: '→', larr: '←', times: '×', mdash: '—', ndash: '–', hellip: '…' };
export function md(html) {
  if (!html) return '';
  let s = String(html)
    .replace(/<svg[\s\S]*?<\/svg>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<(b|strong)>([\s\S]*?)<\/\1>/gi, '**$2**').replace(/<(i|em)>([\s\S]*?)<\/\1>/gi, '*$2*')
    .replace(/<code>([\s\S]*?)<\/code>/gi, '`$1`')
    .replace(/<li[^>]*>/gi, '\n- ').replace(/<\/li>/gi, '')
    .replace(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi, '\n\n**$1**\n')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|ul|ol|pre|table|h\d)>/gi, '\n').replace(/<(p|div|tr|ul|ol|pre|table)[^>]*>/gi, '\n')
    .replace(/<td[^>]*>/gi, ' | ').replace(/<[^>]+>/g, '')
    .replace(/&(#?\w+);/g, (m, e) => ENT[e] ?? (e.startsWith('#') ? String.fromCharCode(Number(e.slice(1))) : m));
  return s.split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
const txt = (h) => md(h).replace(/\*\*|`/g, '').trim();

// ---------- item converters (Study Hub shapes -> Ace Lab LessonItem) ----------
let seq = 0;
const nid = () => `i${++seq}`;
function fromStep(s) {
  const why = s.why ? txt(s.why) : undefined;
  const q = s.q ? txt(s.q) : '';
  switch (s.t) {
    case 'mcq': return Array.isArray(s.opts) && Number.isInteger(s.a) && s.opts[s.a] !== undefined ? [{ id: nid(), type: 'mc', q, options: s.opts.map(txt), answer: s.a, explain: why }] : [];
    case 'tf': return typeof s.a === 'boolean' ? [{ id: nid(), type: 'tf', q, answer: s.a, explain: why }] : [];
    case 'multi': return Array.isArray(s.opts) && Array.isArray(s.a) ? [{ id: nid(), type: 'multi', q, options: s.opts.map(txt), answers: s.a, explain: why }] : [];
    case 'input': case 'cmd': {
      const acc = (Array.isArray(s.a) ? s.a : [s.a]).filter((x) => x !== undefined && x !== null).map(String);
      return acc.length ? [{ id: nid(), type: 'input', q, accept: acc, explain: why }] : [];
    }
    case 'match': return (s.pairs ?? []).map(([a, b]) => ({ id: nid(), type: 'card', front: txt(a), back: txt(b) }));
    case 'order': return Array.isArray(s.items) ? [{ id: nid(), type: 'open', q: `${q} (put in order)`, answer: s.items.map(txt).join(' → '), explain: why }] : [];
    default: return [];
  }
}
function fromPackItem(it, type) {
  if (type === 'flash' && it.front && it.back) return [{ id: nid(), type: 'card', front: txt(it.front), back: txt(it.back) }];
  const q = txt(it.q ?? it.prompt ?? it.question ?? '');
  const choices = it.choices ?? it.opts;
  if (q && Array.isArray(choices) && Number.isInteger(it.answer) && choices[it.answer] !== undefined) {
    return [{ id: nid(), type: 'mc', q, options: choices.map((c) => txt(typeof c === 'string' ? c : c.text ?? String(c))), answer: it.answer, explain: it.explain ? txt(it.explain) : undefined }];
  }
  if (q && typeof it.answer === 'string') {
    const extra = [it.steps?.length ? `Steps:\n${it.steps.map((s) => `- ${txt(s)}`).join('\n')}` : '', it.example ? `Example: ${txt(it.example)}` : '', it.mistake ? `Common mistake: ${txt(it.mistake)}` : ''].filter(Boolean).join('\n\n');
    return [{ id: nid(), type: 'open', q, answer: txt(it.answer), explain: extra || undefined }];
  }
  if (it.left !== undefined && it.right !== undefined) return [{ id: nid(), type: 'card', front: txt(String(it.left)), back: txt(String(it.right)) + (it.explain ? `\n\n${txt(it.explain)}` : '') }];
  if (it.title && it.goal) { // terminal drill
    const body = [`Goal: ${txt(it.goal)}`, it.commandsToPractice?.length ? `Commands:\n${it.commandsToPractice.map((c) => `- \`${c}\``).join('\n')}` : '', it.expectedOutcome ? `You should see: ${txt(it.expectedOutcome)}` : '', it.commonMistake ? `Common mistake: ${txt(it.commonMistake)}` : ''].filter(Boolean).join('\n\n');
    return [{ id: nid(), type: 'open', q: txt(it.title), answer: body }];
  }
  if (it.symptom && (it.fix || it.rootCause)) {
    return [{ id: nid(), type: 'open', q: `${txt(it.title ?? 'Scenario')}: ${txt(it.symptom)}`, answer: [it.rootCause ? `Cause: ${txt(it.rootCause)}` : '', it.fix ? `Fix: ${txt(Array.isArray(it.fix) ? it.fix.join('; ') : it.fix)}` : ''].filter(Boolean).join('\n\n') }];
  }
  return [];
}
const clean = (items) => items.filter((i) => !PERSONAL.test(JSON.stringify(i)) && !BANNED.test(JSON.stringify(i)));

function resourcesMd(items) {
  return items.filter((r) => r.url && /^https:\/\//.test(r.url)).map((r) => `- **${txt(r.title)}**${r.desc ? `: ${txt(r.desc)}` : ''} (${r.url})`).join('\n');
}
function tasksMd(items) { return items.map((t) => `- **${txt(t.title)}**${t.desc ? `: ${txt(t.desc)}` : ''}`).join('\n'); }

// ---------- building ----------
const classes = [];
function cls(meta) { const c = { ...meta, lessons: [] }; classes.push(c); return c; }
function addItemLessons(c, title, items, size, intro) {
  const list = clean(items);
  for (let i = 0; i < list.length; i += size) {
    const chunk = list.slice(i, i + size);
    const part = list.length > size ? ` · set ${i / size + 1}` : '';
    const kind = chunk.every((x) => x.type === 'card') ? 'flashcards' : 'practice questions';
    c.lessons.push({ title: `${title}${part}`, body: intro ?? `${chunk.length} ${kind}.`, items: chunk });
  }
}
function readPack(f) { return JSON.parse(readFileSync(f, 'utf8')); }
const packDir = join(root, 'content/packs'), gameDir = join(root, 'content/games');
const packFiles = readdirSync(packDir).filter((f) => f.endsWith('.json') && !BANNED.test(f));
const gameFiles = existsSync(gameDir) ? readdirSync(gameDir).filter((f) => f.endsWith('.json') && !BANNED.test(f)) : [];
const skip = (f) => /^(KB|NEWS)_/.test(f);

function packInto(c, files) {
  for (const f of files) {
    if (skip(f)) continue;
    const d = readPack(join(packDir, f));
    const title = txt(d.title ?? f).replace(/\s*\(\d+( items)?\)\s*$/i, '');
    if (d.type === 'resources') { const body = resourcesMd(d.items ?? []); if (body) c.lessons.push({ title, body: `Free resources, checked in Study Hub.\n\n${body}`, items: [] }); continue; }
    if (d.type === 'tasks') { c.lessons.push({ title, body: tasksMd(d.items ?? []), items: [] }); continue; }
    if (['quiz', 'flash', 'kb', 'scenario'].includes(d.type)) addItemLessons(c, title, (d.items ?? []).flatMap((it) => fromPackItem(it, d.type)), d.type === 'flash' ? 30 : 20);
  }
}
const files = (re) => packFiles.filter((f) => re.test(f)).sort();

// public GENERAL (Study Hub checked)
const IT = { family: 'Computer Science & IT', level: 'college', status: 'CLEARED', access: 'public' };
packInto(cls({ id: 'sh-cyber', title: 'Cybersecurity Basics', summary: 'Core security ideas, red team vs blue team, SOC drills.', subject: 'Cybersecurity', tags: 'it cyber security networking', icon: 'shield-checkmark', ...IT }),
  files(/^CYBER_|^ALL_quiz_cyber|^RES_cybersecurity/));
packInto(cls({ id: 'sh-itfix', title: 'IT Troubleshooting & Commands', summary: 'Break-fix scenarios, command challenges, ports and acronyms.', subject: 'IT Support', tags: 'it networking linux windows support', icon: 'construct', ...IT }),
  files(/^ALL_flash_breakfix|^ALL_flash_cmd|^ALL_quiz_port|^ALL_flash_math_english|^ALL_resources/));
packInto(cls({ id: 'sh-career', title: 'Tech Careers, Interviews & Co-op', summary: 'STAR answers, technical interview practice, a career checklist.', subject: 'Careers', tags: 'career coop interview it business', icon: 'briefcase', ...IT, level: '' }),
  files(/^COOP_|^RES_career/));
packInto(cls({ id: 'sh-certs', title: 'IT Certifications & Next Steps', summary: 'CCNA 2, cloud, DevOps and Python practice, plus free cert study paths.', subject: 'Certifications', tags: 'it cert cloud devops python networking cyber', icon: 'ribbon', ...IT }),
  files(/^FUTURE_/));
const games = cls({ id: 'sh-games', title: 'Networking & Linux Skill Games', summary: 'Subnetting, CIDR, binary, chmod, ports, OSI and IOS drills.', subject: 'Networking', tags: 'it networking linux subnetting', icon: 'game-controller', ...IT });
for (const f of gameFiles.filter((f) => /^checked_game_/.test(f) && !/terminal_drills/.test(f)).sort()) {
  const d = readPack(join(gameDir, f));
  const name = txt(d.title ?? f.replace(/^checked_game_|\.json$/g, '').replace(/_/g, ' ')).replace(/^\w/, (x) => x.toUpperCase());
  addItemLessons(games, name, (d.items ?? []).flatMap((it) => fromPackItem(it, 'game')), 20);
}

// code-joined CST practice banks (for classmates)
const BANKS = [
  ['CST8182', 'Networking Fundamentals · practice bank', 'networking', 'git-network'],
  ['CST8202', 'Windows Desktop Support · practice bank', 'windows', 'logo-windows'],
  ['CST8207', 'GNU/Linux System Support · practice bank', 'linux', 'terminal'],
  ['DSN2003', 'AI Creativity, Impact & Ethics · practice bank', 'design ai', 'sparkles'],
  ['ENL1004', 'Professional Communication · practice bank', 'english writing', 'create'],
];
for (const [code, title, tags, icon] of BANKS) {
  const c = cls({ id: `bank-${code.toLowerCase()}`, title, summary: 'Practice questions, flashcards and fixes from Study Hub. Join with a class code.', subject: code, family: 'Computer Science & IT', level: 'college', tags: `${tags} ${code.toLowerCase()} cst`, icon, status: 'CLEARED', access: 'code' });
  packInto(c, files(new RegExp(`^${code}_|^RES_${tags.split(' ')[0]}`)));
  const tg = gameFiles.filter((f) => f.includes(code.toLowerCase()) || (code === 'CST8182' && /wireshark|scenario_cst8182/.test(f)));
  for (const f of tg) { const d = readPack(join(gameDir, f)); addItemLessons(c, txt(d.title ?? f.replace(/\.json$/, '').replace(/_/g, ' ')), (d.items ?? []).flatMap((it) => fromPackItem(it, 'game')), 15); }
}

// owner-private: the owner's own courses. Everything Study Hub has for each one,
// exam prep first. Stable ids (my-<code>) so progress survives regeneration.
const COURSES = {
  CST8182: { name: 'Networking Fundamentals', dir: 'net', icon: 'git-network', tone: 'blue' },
  CST8207: { name: 'GNU/Linux System Support', dir: 'linux', icon: 'terminal', tone: 'green' },
  CST8202: { name: 'Windows Desktop Support', dir: 'win', icon: 'logo-windows', tone: 'indigo' },
  ENL1004: { name: 'Professional Communication Essentials', icon: 'create', tone: 'pink' },
  DSN2003: { name: 'AI Creativity, Impact & Ethics', icon: 'sparkles', tone: 'purple' },
};
const SKIP_TAGS = new Set(['found', 'lab']);
for (const [code, k] of Object.entries(COURSES)) {
  const c = cls({ id: `my-${code.toLowerCase()}`, title: k.name, summary: `Your ${code} class: exam prep, every lesson, question bank and flashcards from Study Hub. Only your owner account can see it.`, subject: code, family: 'Computer Science & IT', level: 'college', tags: `private ${code.toLowerCase()}`, icon: k.icon, status: 'CLEARED', access: 'private' });
  const C = k.dir && existsSync(join(root, k.dir, 'index.html')) ? loadCourse(root, k.dir).COURSE : null;
  if (C?.bank) {
    // 1. exam prep: one set per exam tag, named after the matching mock
    const byTag = {};
    for (const b of C.bank.filter((x) => x.t)) for (const t of b.tags ?? []) if (!SKIP_TAGS.has(t)) (byTag[t] ??= []).push(b);
    for (const [tag, list] of Object.entries(byTag).sort((a, b) => (a[0] === 'final' ? -1 : b[0] === 'final' ? 1 : 0))) {
      if (list.length < 8) continue;
      const mock = (C.mocks ?? []).find((m) => m.id === tag || m.id === 'fin' && tag === 'final') ?? (C.mocks ?? []).find((m) => m.mix?.tags?.includes(tag));
      const label = mock ? txt(mock.title).replace(/\s*mock\b/i, '') : `${tag.toUpperCase()} prep`;
      addItemLessons(c, `Exam prep · ${label}`, list.flatMap(fromStep), 25, mock ? `Practice for ${label}. ${mock.minutes ? `Real one: about ${mock.minutes} minutes.` : ''}` : undefined);
    }
  }
  if (C?.sheets?.length) for (const sh of C.sheets) c.lessons.push({ title: `Cheat sheet · ${txt(sh.title)}`.slice(0, 160), body: md(sh.html), items: [] });
  if (C?.examples?.length) c.lessons.push({ title: 'Worked examples', body: 'Read the problem, try it, then reveal the steps.', items: clean(C.examples.map((x) => ({ id: nid(), type: 'open', q: `${txt(x.title)}: ${txt(x.problem)}`, answer: `${(x.steps ?? []).map((st, i) => `${i + 1}. ${txt(st)}`).join('\n')}\n\n**Answer:** ${txt(x.answer ?? '')}` }))) });
  if (C?.units) for (const u of C.units) for (const l of u.lessons ?? []) {
    const learn = (l.steps ?? []).filter((s) => s.t === 'learn').map((s) => `**${txt(s.title ?? '')}**\n\n${md(s.html)}`).join('\n\n');
    const items = clean((l.steps ?? []).flatMap(fromStep));
    c.lessons.push({ title: `${txt(u.title)} · ${txt(l.title)}`.slice(0, 160), body: learn || `${items.length} practice questions.`, items });
  }
  if (C?.termChallenges?.length) addItemLessons(c, 'Terminal challenges', C.termChallenges.map((t) => ({ id: nid(), type: 'open', q: `${txt(t.title)}: ${txt(t.task)}`, answer: txt(t.hint ?? '') })), 10, 'Do these in a real terminal, then check the hint.');
  if (C?.bank) addItemLessons(c, 'Question bank', C.bank.filter((b) => b.t).flatMap(fromStep), 25);
  if (C?.cards) addItemLessons(c, 'Flashcards', C.cards.map((x) => ({ id: nid(), type: 'card', front: txt(x.front), back: txt(x.back) })), 30);
  if (Array.isArray(C?.glossary)) addItemLessons(c, 'Glossary', C.glossary.map(([a, b]) => ({ id: nid(), type: 'card', front: txt(a), back: txt(b) })), 40);
  packInto(c, files(new RegExp(`^${code}_`)));
  if (C?.videos?.length) c.lessons.push({ title: 'Videos', body: `Checked videos for ${code}.\n\n${C.videos.filter((v) => /^https:\/\//.test(v.url ?? '')).map((v) => `- **${txt(v.title)}** (${txt(v.channel ?? '')}): ${txt(v.why ?? '')} ${v.url}`).join('\n')}`, items: [] });
}

// ---------- SQL ----------
const q = (s) => (s == null ? 'NULL' : `'${String(s).replaceAll("'", "''")}'`);
const sql = ['-- generated by gen-catalog.mjs; do not commit'];
let total = 0, pos = 10;
for (const c of classes) {
  // Stable ids: an item's id comes from its own text, a lesson's from its title,
  // so regenerating with more content never moves anyone's progress.
  const seenItems = new Set();
  for (const l of c.lessons) {
    l.items = l.items.filter((it) => {
      const id = h(JSON.stringify([it.type, it.q ?? it.front, it.options ?? it.back ?? it.answer ?? it.accept]));
      if (seenItems.has(id)) return false;
      seenItems.add(id); it.id = id; return true;
    });
  }
  const lessons = c.lessons.filter((l) => l.body || l.items.length);
  const seenL = new Map();
  for (const l of lessons) { const base = `${c.id}-${h(l.title)}`; const n = (seenL.get(base) ?? 0) + 1; seenL.set(base, n); l.id = n > 1 ? `${base}-${n}` : base; }
  if (!lessons.length) continue;
  const items = lessons.reduce((n, l) => n + l.items.length, 0);
  total += items;
  const vis = c.access === 'private' ? 'private' : 'shared';
  const owner = vis === 'private' ? "(SELECT id FROM accounts WHERE role = 'owner')" : 'NULL';
  sql.push(`INSERT INTO classes (id, title, summary, visibility, owner_account_id, position) VALUES (${q(c.id)}, ${q(c.title)}, ${q(c.summary)}, '${vis}', ${owner}, ${pos}) ON CONFLICT(id) DO UPDATE SET title = excluded.title, summary = excluded.summary;`);
  const access = c.access === 'private' ? 'personal' : c.access;
  // access/status/join_code are left alone on re-run, so the owner's publish choices stick
  const code = access === 'code' ? q(Array.from(randomBytes(6), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('')) : 'NULL';
  sql.push(`INSERT INTO class_meta (class_id, access, join_code, subject, family, level, tags, status, icon, item_count, created_by) VALUES (${q(c.id)}, ${q(access)}, ${code}, ${q(c.subject)}, ${q(c.family)}, ${q(c.level)}, ${q(c.tags)}, ${q(c.status)}, ${q(c.icon)}, ${items}, 'catalog') ON CONFLICT(class_id) DO UPDATE SET subject = excluded.subject, family = excluded.family, level = excluded.level, tags = excluded.tags, icon = excluded.icon, item_count = excluded.item_count;`);
  if (vis === 'private') sql.push(`INSERT OR IGNORE INTO enrollments (account_id, class_id, created_at) SELECT id, ${q(c.id)}, ${Date.now()} FROM accounts WHERE role = 'owner';`);
  lessons.forEach((l, i) => {
    sql.push(`INSERT INTO lessons (id, class_id, position, title, body_md, items_json) VALUES (${q(l.id)}, ${q(c.id)}, ${i + 1}, ${q(l.title)}, ${q(l.body)}, ${l.items.length ? q(JSON.stringify(l.items)) : 'NULL'}) ON CONFLICT(id) DO UPDATE SET position = excluded.position, title = excluded.title, body_md = excluded.body_md, items_json = excluded.items_json;`);
  });
  console.error(`${c.access.padEnd(8)} ${c.id.padEnd(16)} ${String(lessons.length).padStart(4)} lessons ${String(items).padStart(5)} items  ${c.title}`);
  pos++;
}
writeFileSync(out, sql.join('\n') + '\n');
console.error(`TOTAL ${classes.length} classes, ${total} items -> ${out}`);
