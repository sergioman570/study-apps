import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeDb, migrationFiles } from './d1.mjs';

const USER_TABLES = ['accounts', 'sessions', 'enrollments', 'completions', 'saves', 'save_history'];

test('migrations are additive only: no DROP, no rename, no delete or update of user tables', () => {
  for (const f of migrationFiles()) {
    const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8').replace(/--.*$/gm, '').toUpperCase();
    assert.ok(!/\bDROP\b/.test(sql), `${f}: DROP`);
    assert.ok(!/\bRENAME\b/.test(sql), `${f}: RENAME`);
    for (const t of USER_TABLES) {
      assert.ok(!new RegExp(`\\b(DELETE\\s+FROM|UPDATE)\\s+${t.toUpperCase()}\\b`).test(sql), `${f}: writes ${t}`);
      assert.ok(!new RegExp(`INSERT\\s+OR\\s+REPLACE\\s+INTO\\s+${t.toUpperCase()}\\b`).test(sql), `${f}: replaces ${t}`);
    }
  }
});

test('every migration re-applies safely on a database that already has data', () => {
  const db = makeDb();
  db.raw.exec("INSERT INTO accounts (id,email,role,created_at) VALUES ('a1','keep@example.test','member',1); INSERT INTO saves (account_id,revision,data,updated_at) VALUES ('a1',7,'{\"v\":1}',1);");
  for (const f of migrationFiles()) db.raw.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8'));
  assert.equal(db.raw.prepare('SELECT revision FROM saves WHERE account_id = ?').get('a1').revision, 7);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM accounts').get().n, 1);
});

test('re-running the seed never touches accounts, enrollments, completions or saves', () => {
  const db = makeDb();
  db.raw.exec("INSERT INTO accounts (id,email,role,created_at) VALUES ('a1','keep@example.test','member',1); INSERT INTO enrollments VALUES ('a1','civics-starter',1); INSERT INTO completions VALUES ('a1','civics-starter-t1',1);");
  db.raw.exec(readFileSync(new URL('../seed.sql', import.meta.url), 'utf8'));
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM completions').get().n, 1);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM enrollments').get().n, 1);
});
