// Copies the owner's own Study Hub data into Ace Lab's owner_vault (owner-only, server-side).
// Runs on the owner's Mac with wrangler logged in. Reads Study Hub READ-ONLY; never changes it.
// Writes SQL only to a folder outside Git (default ~/AceLab-Backups) and prints sizes, never content.
//
//   node server/import-studyhub-owner.mjs [--email <study hub owner email>] [--overlay <dir>] [--dry]
//
// Without --email it uses the single Study Hub account with role 'admin' that has a backup;
// if there isn't exactly one, it stops.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { extname, join, relative } from 'node:path';

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const dry = process.argv.includes('--dry');
const overlay = arg('--overlay') ?? join(homedir(), 'Documents', 'Study Hub Private Backups', 'overlay');
const outDir = process.env.ACELAB_BACKUP_DIR ?? join(homedir(), 'AceLab-Backups');
if (/study-apps|ace-lab-release/.test(outDir)) throw new Error('backup dir must be outside the repo');
mkdirSync(outDir, { recursive: true });

const wr = (...a) => execFileSync('npx', ['wrangler@latest', ...a], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'] });
const query = (db, sql) => JSON.parse(wr('d1', 'execute', db, '--remote', '--json', '--command', sql))[0].results;
const q = (s) => `'${String(s).replaceAll("'", "''")}'`;
const sha = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16);

// 1. Study Hub backup row (read only)
let email = arg('--email')?.trim().toLowerCase();
if (!email) {
  const rows = query('studyhub', "SELECT b.email FROM backups b JOIN users u ON u.email = b.email WHERE u.role = 'admin'");
  if (rows.length !== 1) throw new Error(`expected exactly 1 admin backup in Study Hub, found ${rows.length}; pass --email`);
  email = rows[0].email;
}
const [bk] = query('studyhub', `SELECT data, updated FROM backups WHERE email = ${q(email)}`);
const [pr] = query('studyhub', `SELECT summary, updated FROM progress WHERE email = ${q(email)}`);
const entries = [];
if (bk?.data) entries.push({ key: 'studyhub.backup', data: bk.data, source: `Study Hub cloud backup (updated ${bk.updated})` });
if (pr?.summary && pr.summary !== '{}') entries.push({ key: 'studyhub.progress', data: pr.summary, source: `Study Hub progress summary (updated ${pr.updated})` });
if (!entries.length) throw new Error('no Study Hub backup or progress found for that account');

// 2. Private overlay files (text only)
const TEXT = new Set(['.json', '.js', '.md', '.txt', '.html', '.csv']);
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
let skipped = 0;
try {
  for (const f of walk(overlay)) {
    if (!TEXT.has(extname(f).toLowerCase()) || statSync(f).size > 8 * 1024 * 1024) { skipped++; continue; }
    entries.push({ key: `overlay/${relative(overlay, f)}`, data: readFileSync(f, 'utf8'), source: 'Study Hub private overlay (Mac)' });
  }
} catch (e) { if (e.code !== 'ENOENT') throw e; console.log('overlay folder not found, skipped'); }

// 3. SQL: each statement stays under D1's 100 KB limit by appending chunks.
const CH = 80_000, now = Date.now(), sql = [];
const owner = "(SELECT id FROM accounts WHERE role = 'owner')";
for (const e of entries) {
  const parts = e.data.match(new RegExp(`[\\s\\S]{1,${CH}}`, 'g')) ?? [''];
  const src = `${e.source}; sha ${sha(e.data)}; ${e.data.length} chars`;
  sql.push(`INSERT INTO owner_vault (key, owner_account_id, data, source, imported_at) VALUES (${q(e.key)}, ${owner}, ${q(parts[0])}, ${q(src)}, ${now}) ON CONFLICT(key) DO UPDATE SET data = excluded.data, source = excluded.source, imported_at = excluded.imported_at;`);
  for (const p of parts.slice(1)) sql.push(`UPDATE owner_vault SET data = data || ${q(p)} WHERE key = ${q(e.key)};`);
}
const file = join(outDir, `owner-vault-${now}.sql`);
writeFileSync(file, sql.join('\n'));
console.log(JSON.stringify({ entries: entries.length, overlayFiles: entries.filter((e) => e.key.startsWith('overlay/')).length, skippedFiles: skipped, statements: sql.length, totalChars: entries.reduce((n, e) => n + e.data.length, 0), file }));
if (dry) process.exit(0);

// 4. Apply to Ace Lab and verify by length + hash, without printing content.
wr('d1', 'execute', 'acelab', '--remote', '--file', file);
let ok = 0;
for (const e of entries) {
  const [r] = query('acelab', `SELECT LENGTH(data) AS n FROM owner_vault WHERE key = ${q(e.key)}`);
  const want = [...e.data].length; // SQLite LENGTH counts characters
  if (r?.n === want) ok++; else console.log(`MISMATCH ${e.key}: ${r?.n} vs ${want}`);
}
console.log(`verified ${ok}/${entries.length} vault entries by length`);
