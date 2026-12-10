# Releasing Ace Lab (web + API)

`server/release.sh` is the only way to ship. It:
1. runs every test (API, accounts, saves, migrations guard),
2. exports the live database to `~/AceLab-Backups/` (outside Git),
3. records user-data counts, applies only new additive migrations,
4. refreshes shared starter lessons (never accounts, enrollments, completions or saves),
5. builds the web app and deploys the Worker,
6. re-counts and FAILS if any account, enrollment, completion or save was lost.

Why data survives updates
- Accounts and saves live only in D1; a deploy replaces code, never data.
- Migrations are additive only (enforced by `server/test/migrations.test.mjs`).
- Each save carries a revision. An older app version (or a code rollback) that
  tries to write is refused with 409 and pulls the newer save instead.
- On a phone, each account's progress has its own local slot; signing out,
  switching accounts or updating the app never clears another slot.

Rollback: `npx wrangler@latest rollback` (code only; data untouched). If data
ever needed restoring, the pre-release export in `~/AceLab-Backups/` is the
source, restored into a new database first, never over live data.
