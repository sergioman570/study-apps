// Data-survival check around a release. Reads counts from the LIVE database via
// wrangler (no user content leaves the database: counts and revision sums only).
//   node survival.mjs snapshot <file>     record counts
//   node survival.mjs compare <before> <after>   fail if any user data shrank
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const SQL = `SELECT
  (SELECT COUNT(*) FROM accounts) AS accounts,
  (SELECT COUNT(*) FROM accounts WHERE role = 'owner') AS owners,
  (SELECT COUNT(*) FROM enrollments) AS enrollments,
  (SELECT COUNT(*) FROM completions) AS completions,
  (SELECT COUNT(*) FROM saves) AS saves,
  (SELECT COALESCE(SUM(revision), 0) FROM saves) AS save_revisions,
  (SELECT COUNT(*) FROM save_history) AS save_history`;

const [cmd, a, b] = process.argv.slice(2);
if (cmd === 'snapshot') {
  const out = execFileSync('npx', ['wrangler@latest', 'd1', 'execute', 'acelab', '--remote', '--json', '--command', SQL], { encoding: 'utf8' });
  const row = JSON.parse(out)[0].results[0];
  writeFileSync(a, JSON.stringify(row, null, 1));
  console.log('snapshot', row);
} else if (cmd === 'compare') {
  const before = JSON.parse(readFileSync(a, 'utf8')), after = JSON.parse(readFileSync(b, 'utf8'));
  const shrank = Object.keys(before).filter((k) => Number(after[k]) < Number(before[k]));
  if (after.owners > 1) shrank.push('owners>1');
  console.log({ before, after });
  if (shrank.length) { console.error(`SURVIVAL FAIL: ${shrank.join(', ')}. Roll back code: npx wrangler@latest rollback`); process.exit(1); }
  console.log('SURVIVAL PASS: no account, enrollment, completion or save was lost.');
} else {
  console.error('usage: survival.mjs snapshot <file> | compare <before> <after>'); process.exit(2);
}
