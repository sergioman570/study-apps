// Builds one pack from a full Subject Library set (13 Docs: breakdown, 3 lecture
// docs, 2 assignment docs, 2 drill docs, activities, games, glossary/cheat sheet,
// exam pack, worked examples/study guide). Pure: takes { name: text } and returns
// { pack, report }.
import { convertDrills, parseOptions, parseTF, unescapeDoc } from './convert.mjs';

const RULE = /^=+$/;
const clean = (t) => unescapeDoc(t).split('\n').map((l) => l.replace(/\s+$/, ''));

/** Which kind of doc is this, from its first line. */
export function docKind(text) {
  const first = unescapeDoc(text).split('\n')[0];
  const rules = [
    ['breakdown', /Topic Breakdown/i], ['lectures', /Lectures/i], ['assignments', /Practice Assignments/i],
    ['drills', /Drills/i], ['activities', /Activities/i], ['games', /Games/i], ['glossary', /Glossary/i],
    ['exam', /Exam Pack/i], ['examples', /Worked-Example/i],
  ];
  return rules.find(([, re]) => re.test(first))?.[0] ?? null;
}

/** Split lines into blocks at heading lines matching `re` (the heading is kept). */
function blocks(lines, re) {
  const out = [];
  let cur = null;
  for (const l of lines) {
    const m = l.match(re);
    if (m) { cur = { m, lines: [] }; out.push(cur); continue; }
    if (cur && !RULE.test(l.trim())) cur.lines.push(l);
  }
  return out;
}

const md = (ls) => ls.join('\n').replace(/\n{3,}/g, '\n\n').trim();
const topicNum = (s) => +(String(s).match(/Topic\s+(\d+)/i)?.[1] ?? 0);
const levelOf = (n) => (n <= 4 ? 'highschool' : n <= 8 ? 'college' : 'university');

export function parseBreakdown(text) {
  const lines = clean(text);
  const split = lines.findIndex((l) => /HOW STUDENTS MESS THIS UP/i.test(l));
  const topics = {};
  for (const b of blocks(lines.slice(0, split < 0 ? undefined : split), /^TOPIC\s+(\d+):\s*(.+)$/)) {
    topics[+b.m[1]] = { title: b.m[2].trim(), overview_md: md(b.lines.filter((l) => !/^---/.test(l.trim()))) };
  }
  if (split >= 0) {
    for (const l of lines.slice(split + 1)) {
      const m = l.match(/^\d+\.\s+Topic\s+(\d+)\s*\(([^)]*)\):\s*(.+)$/);
      if (m && topics[+m[1]]) topics[+m[1]].mistakes_md = m[3].trim();
    }
  }
  return topics;
}

export function parseLectures(text) {
  const out = {};
  for (const b of blocks(clean(text), /^LECTURE\s+(\d+):\s*(.+)$/)) {
    const sec = { lesson: [], outline: [], check: [] };
    let k = 'lesson';
    for (const l of b.lines) {
      if (/^\d\.\s+FULL WRITTEN LESSON/i.test(l)) { k = 'lesson'; continue; }
      if (/^\d\.\s+TEACH-IT OUTLINE/i.test(l)) { k = 'outline'; continue; }
      if (/^\d\.\s+FIVE-QUESTION CHECK/i.test(l)) { k = 'check'; continue; }
      sec[k].push(l);
    }
    const check = [];
    for (const l of sec.check) {
      const q = l.match(/^Q\d+\.\s*(.+)$/);
      const a = l.match(/^Answers?:\s*(.+)$/i);
      if (q) check.push({ q: q[1].trim(), a: '' });
      else if (a && check.length) check[check.length - 1].a = a[1].trim();
      else if (l.trim() && check.length) check[check.length - 1][check[check.length - 1].a ? 'a' : 'q'] += ' ' + l.trim();
    }
    out[+b.m[1]] = {
      body_md: md(sec.lesson),
      outline: sec.outline.map((l) => l.replace(/^\s*-\s*/, '').trim()).filter(Boolean),
      check,
    };
  }
  return out;
}

export function parseAssignments(text) {
  const out = {};
  for (const b of blocks(clean(text), /^ASSIGNMENT\s+(\d+):\s*(.+?)(?:\s*\(\d+ QUESTIONS\))?$/)) {
    const keyAt = b.lines.findIndex((l) => /^WORKED ANSWER KEY/i.test(l));
    const qs = [];
    for (const l of b.lines.slice(0, keyAt)) {
      if (/^QUESTIONS\s*$/i.test(l.trim()) || !l.trim()) continue;
      const m = l.match(/^(\d+)\.\s+(.+)$/);
      if (m) qs.push({ n: +m[1], q: m[2].trim() });
      else if (qs.length) qs[qs.length - 1].q += '\n' + l.trim();
    }
    const keys = {};
    let last = null;
    for (const l of b.lines.slice(keyAt + 1)) {
      const m = l.match(/^(\d+)\.\s+Answer:\s*(.+)$/);
      if (m) { last = +m[1]; keys[last] = m[2].trim(); }
      else if (last && l.trim()) keys[last] += '\n' + l.trim();
    }
    out[+b.m[1]] = qs.map((q) => ({ ...q, key: keys[q.n] ?? '' }));
  }
  return out;
}

export function parseActivities(text) {
  return blocks(clean(text), /^ACTIVITY\s+(\d+)\s*\(([^)]*)\):\s*(.+)$/).map((b) => {
    const at = b.lines.findIndex((l) => /^SOLUTION|^MARKING GUIDE/i.test(l));
    return {
      n: +b.m[1], title: b.m[3].trim(), topic: topicNum(b.m[2]),
      body_md: md(b.lines.slice(0, at < 0 ? undefined : at).filter((l) => !/^INSTRUCTIONS:?\s*$/i.test(l.trim()))),
      marking_md: at < 0 ? '' : md(b.lines.slice(at)),
    };
  });
}

export function parseGames(text) {
  return blocks(clean(text), /^GAME\s+(\d+):\s*(.+)$/).map((b) => {
    const at = b.lines.findIndex((l) => /^ANSWER KEY/i.test(l));
    return {
      n: +b.m[1], title: b.m[2].replace(/"/g, '').trim(),
      body_md: md(b.lines.slice(0, at < 0 ? undefined : at)),
      answers_md: at < 0 ? '' : md(b.lines.slice(at + 1)),
    };
  });
}

export function parseGlossary(text) {
  const lines = clean(text);
  const p2 = lines.findIndex((l) => /^PART 2/i.test(l));
  const glossary = [];
  for (const l of lines.slice(0, p2 < 0 ? undefined : p2)) {
    const m = l.match(/^\d+\.\s+([^:]+):\s*(.+?)(?:\s+Example:\s*(.+))?$/);
    if (m) glossary.push({ term: m[1].trim(), def: m[2].trim(), ...(m[3] ? { example: m[3].trim() } : {}) });
  }
  return { glossary, cheatSheet_md: p2 < 0 ? '' : md(lines.slice(p2 + 1).filter((l) => !RULE.test(l.trim()))) };
}

export function parseExam(text, packId) {
  const lines = clean(text);
  const idx = (re) => lines.findIndex((l) => re.test(l));
  const a = idx(/^SECTION A:/), b = idx(/^SECTION B:/), c = idx(/^SECTION C:/), d = idx(/^SECTION D:/);
  const key = idx(/MARKING SCHEME|ANSWER KEY/i), score = idx(/^SCORE-YOURSELF/i);
  const ka = idx(/^SECTION A \(/), kb = idx(/^SECTION B \(/), kc = idx(/^SECTION C \(/), kd = idx(/^SECTION D \(/);
  const keyText = (s, e) => lines.slice(s + 1, e).join(' | ');
  const answers = {};
  for (const m of keyText(ka, kb).matchAll(/(\d+)\.\s*([A-F])\b/g)) answers[+m[1]] = m[2];
  for (const m of keyText(kb, kc).matchAll(/(\d+)\.\s*((?:True|False)[^|]*)/g)) answers[+m[1]] = m[2].trim();

  const mc = [];
  for (let i = a + 1; i < b; i++) {
    const m = lines[i].match(/^(\d+)\.\s+(.+)$/);
    if (m && /^A\)\s/.test(lines[i + 1] ?? '')) {
      const options = parseOptions(lines[i + 1]);
      mc.push({ id: `${packId}-exam-${m[1]}`, n: +m[1], type: 'mc', difficulty: 'exam', q: m[2].trim(), options, answer: 'ABCDEF'.indexOf(answers[+m[1]]) });
    }
  }
  const tf = [];
  for (const l of lines.slice(b + 1, c)) {
    const m = l.match(/^(\d+)\.\s+(.+)$/);
    const t = m && parseTF(answers[+m[1]] ?? '');
    if (m && t) tf.push({ id: `${packId}-exam-${m[1]}`, n: +m[1], type: 'tf', difficulty: 'exam', q: m[2].trim(), answer: t.value, ...(t.explain ? { explain: t.explain } : {}) });
  }
  const written = [];
  const keys = {};
  let last = null;
  for (const l of lines.slice(kc + 1, score < 0 ? undefined : score)) {
    if (/^SECTION D \(/.test(l) || RULE.test(l.trim())) continue;
    const m = l.match(/^(\d+)\.\s+(.+)$/);
    if (m) { last = +m[1]; keys[last] = m[2].trim(); } else if (last && l.trim()) keys[last] += '\n' + l.trim();
  }
  last = null;
  for (const l of lines.slice(c + 1, key)) {
    if (/^SECTION D:/.test(l) || RULE.test(l.trim()) || !l.trim()) continue;
    const m = l.match(/^(\d+)\.\s+(.+)$/);
    if (m) { written.push({ n: +m[1], q: m[2].trim() }); last = written[written.length - 1]; } else if (last) last.q += '\n' + l.trim();
  }
  for (const w of written) {
    w.marks = [...w.q.matchAll(/\((\d+(?:\.\d+)?) marks?\)/g)].reduce((s, x) => s + +x[1], 0) || undefined;
    w.key = keys[w.n] ?? '';
  }
  return { mc, tf, written, grading_md: score < 0 ? '' : md(lines.slice(score + 1).filter((l) => !RULE.test(l.trim()))) };
}

export function parseExamples(text) {
  const lines = clean(text);
  const p2 = lines.findIndex((l) => /^PART 2/i.test(l));
  const examples = blocks(lines.slice(0, p2 < 0 ? undefined : p2), /^EXAMPLE\s+(\d+)\s*\(([^)]*)\):\s*(.+)$/).map((b) => ({
    n: +b.m[1], title: b.m[3].trim(), topic: topicNum(b.m[2]), body_md: md(b.lines),
  }));
  return { examples, studyGuide_md: p2 < 0 ? '' : md(lines.slice(p2 + 1).filter((l) => !RULE.test(l.trim()))) };
}

/** Sources from the header "Sources:" lines of every doc, de-duplicated by URL. */
export function parseSources(texts, licences = {}) {
  const seen = new Map();
  for (const t of texts) {
    const head = unescapeDoc(t).split('\n').slice(0, 6).join(' ');
    for (const m of head.matchAll(/([A-Z][^(,;:&]+?)\s*\((https?:\/\/[^)\s]+)\)/g)) {
      const url = m[2];
      if (seen.has(url)) continue;
      const title = m[1].replace(/^(Sources|Primary Reference Frameworks):\s*/i, '').trim();
      seen.set(url, { title, url, licence: licences[url] ?? (/openstax\.org/.test(url) ? 'CC BY 4.0' : 'Referenced only; app text is original') });
    }
  }
  return [...seen.values()];
}

export function buildSubjectPack(docs, meta) {
  const { packId } = meta;
  const by = {};
  const report = { kinds: {}, problems: [], counts: {} };
  for (const [name, text] of Object.entries(docs)) {
    const k = docKind(text);
    if (!k) { report.problems.push(`${name}: unknown doc type`); continue; }
    (by[k] ??= []).push(text);
    report.kinds[k] = (report.kinds[k] ?? 0) + 1;
  }
  const breakdown = by.breakdown ? parseBreakdown(by.breakdown[0]) : {};
  const lectures = Object.assign({}, ...(by.lectures ?? []).map(parseLectures));
  const assigns = Object.assign({}, ...(by.assignments ?? []).map(parseAssignments));
  const drillTopics = (by.drills ?? []).flatMap((t) => {
    const r = convertDrills(t, { packId });
    report.problems.push(...r.report.unparsed, ...r.report.checks.map((c) => `CHECK ${c}`));
    return r.topics;
  });

  const nums = [...new Set([...Object.keys(breakdown), ...Object.keys(lectures), ...drillTopics.map((t) => t.id.slice(1))].map(Number))].sort((a, b) => a - b);
  const topics = nums.map((n) => {
    const drills = drillTopics.find((t) => t.id === `t${n}`);
    const lec = lectures[n];
    const title = breakdown[n]?.title ?? drills?.title ?? `Topic ${n}`;
    const t = { id: `t${n}`, n, title, level: levelOf(n), items: drills?.items ?? [] };
    if (breakdown[n]?.overview_md) t.overview_md = breakdown[n].overview_md;
    if (breakdown[n]?.mistakes_md) t.mistakes_md = breakdown[n].mistakes_md;
    if (lec) t.lecture = { body_md: lec.body_md, outline: lec.outline };
    if (lec?.check?.length) t.check = lec.check.map((c, i) => ({ id: `${packId}-t${n}-chk${i + 1}`, q: c.q, key: c.a }));
    if (assigns[n]?.length) t.assignment = assigns[n].map((a) => ({ id: `${packId}-t${n}-asg${a.n}`, q: a.q, key: a.key }));
    return t;
  });

  const extras = {};
  if (by.glossary) Object.assign(extras, parseGlossary(by.glossary[0]));
  if (by.examples) {
    const e = parseExamples(by.examples[0]);
    extras.workedExamples = e.examples.map((x) => ({ id: `${packId}-ex${x.n}`, ...x }));
    extras.studyGuide_md = e.studyGuide_md;
  }
  if (by.exam) extras.exam = parseExam(by.exam[0], packId);

  const pack = {
    packId, schema: 1, subject: meta.subject, family: meta.family, level: meta.level ?? 'all',
    region: meta.region ?? 'general', version: meta.version ?? '1.0.0',
    qa: meta.qa, sources: parseSources(Object.values(docs), meta.licences), topics,
    activities: (by.activities ? parseActivities(by.activities[0]) : []).map((a) => ({ id: `${packId}-act${a.n}`, ...a })),
    games: (by.games ? parseGames(by.games[0]) : []).map((g) => ({ id: `${packId}-game${g.n}`, ...g })),
    extras,
  };

  const items = topics.flatMap((t) => t.items);
  report.counts = {
    topics: topics.length,
    drills: items.length,
    byType: items.reduce((m, i) => ((m[i.type] = (m[i.type] ?? 0) + 1), m), {}),
    lectures: topics.filter((t) => t.lecture).length,
    checkQs: topics.reduce((s, t) => s + (t.check?.length ?? 0), 0),
    assignmentQs: topics.reduce((s, t) => s + (t.assignment?.length ?? 0), 0),
    activities: pack.activities.length,
    games: pack.games.length,
    glossary: extras.glossary?.length ?? 0,
    workedExamples: extras.workedExamples?.length ?? 0,
    exam: extras.exam ? { mc: extras.exam.mc.length, tf: extras.exam.tf.length, written: extras.exam.written.length } : null,
    sources: pack.sources.length,
  };
  for (const t of topics) {
    if (!t.lecture) report.problems.push(`t${t.n}: no lecture`);
    if (!t.items.length) report.problems.push(`t${t.n}: no drills`);
    for (const a of t.assignment ?? []) if (!a.key) report.problems.push(`${a.id}: no answer key`);
    for (const c of t.check ?? []) if (!c.key) report.problems.push(`${c.id}: no answer`);
  }
  for (const q of extras.exam?.mc ?? []) if (q.answer < 0) report.problems.push(`${q.id}: no exam key`);
  for (const w of extras.exam?.written ?? []) if (!w.key) report.problems.push(`exam Q${w.n}: no marking key`);
  return { pack, report };
}
