// Minimal D1 stand-in on node:sqlite so the real handler runs unchanged.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';

export function makeDb({ seed = true } = {}) {
  const raw = new DatabaseSync(':memory:');
  for (const f of migrationFiles()) raw.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8'));
  if (seed) raw.exec(readFileSync(new URL('../seed.sql', import.meta.url), 'utf8'));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => raw.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...args) }),
    run: async () => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
  });
  return { prepare: (sql) => stmt(sql), raw };
}

export function migrationFiles() {
  return readdirSync(new URL('../migrations/', import.meta.url)).filter((f) => /^m\d{3}-[\w-]+\.sql$/.test(f)).sort();
}
