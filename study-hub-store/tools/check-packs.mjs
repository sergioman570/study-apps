#!/usr/bin/env node
// Validates every pack in src/content/packs. --release refuses non-CLEARED packs.
import { readdirSync, readFileSync } from 'node:fs';
import { validatePack } from './lib/validate.mjs';

const release = process.argv.includes('--release');
const dir = new URL('../src/content/packs/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
let bad = 0;
for (const f of files) {
  const pack = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
  const errors = validatePack(pack, { release });
  const n = pack.topics.reduce((s, t) => s + t.items.length, 0);
  console.log(`${errors.length ? 'FAIL' : 'ok  '} ${f}  [${pack.qa?.status}]  ${n} items`);
  for (const e of errors) console.log(`     ${e}`);
  bad += errors.length ? 1 : 0;
}
if (!files.length) console.log('no packs');
process.exit(bad ? 1 : 0);
