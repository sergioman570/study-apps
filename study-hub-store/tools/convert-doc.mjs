#!/usr/bin/env node
// Usage: node tools/convert-doc.mjs <doc.txt> --pack SL2-CIVICS-COL --subject Civics \
//   --family "Social Sciences" --level college [--status SAMPLE] [--out src/content/packs/x.json]
// Converts a Grinch drills doc (Drive text export) into pack.json and prints a review report.
// If --out exists, topics/items from this doc are merged in (same item id = replaced).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { convertDrills } from './lib/convert.mjs';
import { balanceAnswers } from './lib/balance.mjs';
import { validatePack } from './lib/validate.mjs';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--') && !args[args.indexOf(a) - 1]?.startsWith('--'));
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : d;
};
if (!file || !opt('pack')) {
  console.error('usage: convert-doc.mjs <doc.txt> --pack ID --subject S --family F --level L [--out file] [--status SAMPLE|DRAFT|CLEARED]');
  process.exit(2);
}
const packId = opt('pack');
const out = opt('out', `src/content/packs/${packId}.json`);
const raw = readFileSync(file, 'utf8');
const { topics, report } = convertDrills(raw, { packId });

const sources = [...raw.matchAll(/([A-Z][^(\n,]+?)\s*\((https?:\/\/[^)\s]+)\)/g)].map((m) => ({
  title: m[1].replace(/^Sources:\s*/, '').trim(),
  url: m[2].replace(/\\_/g, '_'),
  licence: /openstax/i.test(m[2]) ? 'CC BY 4.0' : 'CHECK-LICENCE',
}));

let pack = existsSync(out)
  ? JSON.parse(readFileSync(out, 'utf8'))
  : {
      packId, schema: 1, subject: opt('subject'), family: opt('family'), level: opt('level'),
      region: opt('region', 'general'), version: '0.1.0',
      qa: { status: opt('status', 'DRAFT') }, sources: [], topics: [],
    };
for (const t of topics) {
  const existing = pack.topics.find((x) => x.id === t.id);
  if (!existing) pack.topics.push(t);
  else {
    const byId = new Map(existing.items.map((i) => [i.id, i]));
    for (const i of t.items) byId.set(i.id, i);
    existing.items = [...byId.values()].sort((a, b) => a.n - b.n);
  }
}
for (const s of sources) if (!pack.sources.some((x) => x.url === s.url)) pack.sources.push(s);
pack.topics.sort((a, b) => +a.id.slice(1) - +b.id.slice(1));
balanceAnswers(pack);
writeFileSync(out, JSON.stringify(pack, null, 1) + '\n');

const errors = validatePack(pack);
console.log(`wrote ${out}`);
console.log(`items by type: ${JSON.stringify(report.counts)}`);
if (report.checks.length) console.log(`CHECK marks (must be resolved by QA):\n  ${report.checks.join('\n  ')}`);
if (report.multiAnswer.length) console.log(`Blanks with more than one accepted answer (QA confirm):\n  ${report.multiAnswer.join('\n  ')}`);
if (report.unparsed.length) console.log(`Could not parse:\n  ${report.unparsed.join('\n  ')}`);
if (errors.length) console.log(`Validator:\n  ${errors.join('\n  ')}`);
