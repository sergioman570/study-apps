// Converts Grinch "Subject Library" drill docs (Drive text export) into pack items.
// Pure functions: no file or network access, so it is easy to test.

const DIFF = { starter: 'starter', standard: 'standard', 'exam-ready': 'exam', exam: 'exam' };
const TYPE = { mc: 'mc', 't/f': 'tf', tf: 'tf', fib: 'fib', fc: 'card' };

/** Remove the markdown escapes Google Docs adds on export (\[ \_ \* \. \=). */
export function unescapeDoc(text) {
  return text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\\([\[\]_*.=#()\-+!>`|])/g, '$1');
}

/** "fair (or free)" -> ["fair","free"]; "Tenth (10th)" -> ["Tenth","10th"]. */
export function splitAccepted(answer) {
  if (answer.includes(';')) return answer.split(';').map((s) => s.trim().replace(/\.$/, '')).filter(Boolean);
  const m = answer.match(/^(.*?)\s*\((.*)\)\s*\.?$/);
  if (!m) return [answer.replace(/\.$/, '').trim()];
  const main = m[1].trim();
  const alts = m[2]
    .replace(/^or\s+/i, '')
    .split(/\s*(?:,|;|\bor\b)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);
  return [main, ...alts];
}

/** True/False answer, with any bracketed reason kept as the explanation. */
export function parseTF(answer) {
  const m = answer.match(/^(true|false)\b\s*(?:\((.*)\))?\.?$/i);
  if (!m) return null;
  return { value: m[1].toLowerCase() === 'true', explain: m[2]?.trim().replace(/\.$/, '') || undefined };
}

/** "A) x  B) y  C) z  D) w" -> ["x","y","z","w"]. */
export function parseOptions(line) {
  const parts = line.split(/(?:^|\s+)([A-F])\)\s+/).slice(1);
  const out = [];
  for (let i = 0; i < parts.length; i += 2) out.push(parts[i + 1].trim());
  return out;
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * Parse one drills doc. Returns { topics, report } where report lists anything a
 * human must look at (CHECK marks, multi-answer blanks, unparsed lines).
 */
export function convertDrills(rawText, { packId }) {
  const text = unescapeDoc(rawText);
  const lines = text.split('\n').map((l) => l.trim());
  const topics = [];
  const report = { checks: [], multiAnswer: [], unparsed: [], counts: {} };
  let topic = null;
  let cur = null;

  const finish = () => {
    if (!cur) return;
    const item = buildItem(cur, packId, topic, report);
    if (item) topic.items.push(item);
    cur = null;
  };

  for (const line of lines) {
    if (!line || /^=+$/.test(line)) continue;
    const t = line.match(/^TOPIC\s+(\d+)\s+DRILLS:\s*(.+?)\s*(?:\(ITEMS.*\))?$/i);
    if (t) {
      finish();
      topic = { id: `t${t[1]}`, title: titleCase(t[2]), items: [] };
      topics.push(topic);
      continue;
    }
    if (!topic) continue; // header block
    const it = line.match(/^(\d+)\.\s+\[([^\]]+)\]\s+\[([^\]]+)\]\s*(.*)$/);
    if (it) {
      finish();
      cur = { n: +it[1], diff: it[2], type: it[3], q: it[4], options: null, answer: null, extra: [] };
      continue;
    }
    if (!cur) {
      report.unparsed.push(line);
      continue;
    }
    if (/^A\)\s/.test(line)) cur.options = parseOptions(line);
    else if (/^Answers?:/i.test(line)) cur.answer = line.replace(/^Answers?:\s*/i, '');
    else cur.extra.push(line);
  }
  finish();

  for (const tp of topics) for (const i of tp.items) report.counts[i.type] = (report.counts[i.type] || 0) + 1;
  return { topics, report };
}

function buildItem(c, packId, topic, report) {
  const diff = DIFF[c.diff.toLowerCase()];
  const type = TYPE[c.type.toLowerCase()];
  const id = `${packId}-${topic.id}-${String(c.n).padStart(3, '0')}`;
  const where = `#${c.n} (${topic.title})`;
  const raw = [c.q, c.answer, ...c.extra].join(' ');
  if (/\bCHECK\b/.test(raw)) report.checks.push(where);
  if (!diff || !type) {
    report.unparsed.push(`${where}: unknown label [${c.diff}] [${c.type}]`);
    return null;
  }
  const base = { id, n: c.n, type, difficulty: diff };

  if (type === 'card') {
    const m = c.q.match(/^Front:\s*(.*?)\s*\|\s*Back:\s*(.*)$/);
    if (!m) return bad(report, where, 'flashcard without Front | Back');
    return { ...base, front: m[1], back: m[2] };
  }
  if (c.answer == null) return bad(report, where, 'no Answer line');
  const q = [c.q, ...c.extra].join(' ').trim();

  if (type === 'mc') {
    if (!c.options || c.options.length < 2) return bad(report, where, 'no A) B) options');
    const idx = 'ABCDEF'.indexOf(c.answer.trim().charAt(0).toUpperCase());
    if (idx < 0 || idx >= c.options.length) return bad(report, where, `answer "${c.answer}" not an option`);
    return { ...base, q, options: c.options, answer: idx };
  }
  if (type === 'tf') {
    const tf = parseTF(c.answer);
    if (!tf) return bad(report, where, `T/F answer "${c.answer}"`);
    return { ...base, q, answer: tf.value, ...(tf.explain ? { explain: tf.explain } : {}) };
  }
  // fib
  const accept = splitAccepted(c.answer);
  if (accept.length > 1) report.multiAnswer.push(`${where}: ${accept.join(' / ')}`);
  return { ...base, q: q.replace(/_{3,}/g, '____'), accept };
}

function bad(report, where, why) {
  report.unparsed.push(`${where}: ${why}`);
  return null;
}

function titleCase(s) {
  return s
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .replace(/\b(And|Of|The|In|On|For|To|A|An)\b/g, (w) => w.toLowerCase())
    .replace(/^./, (m) => m.toUpperCase());
}

export { slug };
