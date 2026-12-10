# Ace Lab database migrations

Rules (user data must survive every update):
- Additive only: CREATE TABLE/INDEX IF NOT EXISTS, ALTER TABLE ... ADD COLUMN, INSERT OR IGNORE.
  Never DROP, never DELETE/UPDATE user tables, never rename. `test/migrations.test.mjs` enforces this.
- One file per change, named `mNNN-what.sql` (letter first), applied in name order, never edited after release.
- `release.sh` backs up the live database first, applies only migrations missing from `schema_migrations`,
  deploys, then checks no user data shrank. See ../RELEASE.md.
