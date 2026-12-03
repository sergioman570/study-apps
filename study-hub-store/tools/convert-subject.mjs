#!/usr/bin/env node
// Usage: node tools/convert-subject.mjs <folder of .txt doc exports> --pack SL2-CIVICS-ALL \
//   --subject Civics --family "Social Sciences" [--qa-by Grizz --qa-date 2026-12-01 --status CLEARED]
// Builds one pack from a whole Subject Library set and prints a review report.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildSubjectPack } from './lib/subject.mjs';
import { validatePack } from './lib/validate.mjs';
import { balanceAnswers } from './lib/balance.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const dir = args[0];
if (!dir || !opt('pack')) { console.error('usage: convert-subject.mjs <dir> --pack ID --subject S --family F [--status CLEARED --qa-by X --qa-date D]'); process.exit(2); }
const docs = Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith('.txt')).sort().map((f) => [f, readFileSync(join(dir, f), 'utf8')]));
const { pack, report } = buildSubjectPack(docs, {
  packId: opt('pack'), subject: opt('subject'), family: opt('family'), region: opt('region', 'general'),
  version: opt('version', '1.0.0'),
  qa: { status: opt('status', 'DRAFT'), ...(opt('qa-by') ? { by: opt('qa-by') } : {}), ...(opt('qa-date') ? { date: opt('qa-date') } : {}) },
});
balanceAnswers(pack);
const out = opt('out', `src/content/packs/${pack.packId}.json`);
writeFileSync(out, JSON.stringify(pack) + '\n');
const errors = validatePack(pack, { release: opt('status') === 'CLEARED' });
console.log(`wrote ${out}`);
console.log('docs:', JSON.stringify(report.kinds));
console.log('counts:', JSON.stringify(report.counts, null, 1));
if (report.problems.length) console.log(`PROBLEMS (${report.problems.length}):\n  ${report.problems.join('\n  ')}`);
if (errors.length) console.log(`VALIDATOR (${errors.length}):\n  ${errors.join('\n  ')}`);
process.exit(errors.length ? 1 : 0);
