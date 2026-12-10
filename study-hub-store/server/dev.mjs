// Local-only API for development and the E2E check. Synthetic data, stub mail,
// in-memory database. Never deployed (the Worker entry is src/index.mjs).
import { createServer } from 'node:http';
import { handle } from './src/index.mjs';
import { outbox } from './src/mailer.mjs';
import { readFileSync } from 'node:fs';
import { makeDb } from './test/d1.mjs';

const db = makeDb();
if (process.env.CATALOG_SQL) db.raw.exec(readFileSync(process.env.CATALOG_SQL, 'utf8')); // generated catalog (outside the repo)
const port = Number(process.env.PORT ?? 8787);
const env = { DB: db, MAIL_MODE: 'stub', OWNER_EMAIL: 'owner@example.test', CORS_ORIGINS: process.env.CORS_ORIGINS ?? 'http://localhost:8081,http://localhost:4173' };

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  if (url.pathname === '/__dev/last-code') { // test hook, dev server only
    const m = [...outbox].reverse().find((x) => x.to === url.searchParams.get('email'));
    res.writeHead(m ? 200 : 404, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    return res.end(JSON.stringify(m ? { code: m.variables.CODE } : {}));
  }
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const r = await handle(new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body }), env);
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(port, () => console.log(`acelab dev api on :${port} (stub mail, synthetic)`));
