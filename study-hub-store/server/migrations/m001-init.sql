-- Ace Lab API schema (Cloudflare D1 / SQLite). Synthetic seed lives in seed.sql.
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,            -- normalized (trim + lowercase): one account per email
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','admin','member')),
  created_at INTEGER NOT NULL,
  role_granted_by TEXT,
  role_granted_at INTEGER
);
-- Exactly one owner, ever. A second owner row is refused by the database itself.
CREATE UNIQUE INDEX IF NOT EXISTS one_owner ON accounts(role) WHERE role = 'owner';

CREATE TABLE IF NOT EXISTS login_codes (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  sent_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rate (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS classes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  visibility TEXT NOT NULL CHECK (visibility IN ('shared','private')),
  owner_account_id TEXT REFERENCES accounts(id),
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS lessons (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES classes(id),
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  body_md TEXT NOT NULL,
  pack_id TEXT,
  topic_id TEXT,
  items_json TEXT                       -- optional practice items for server-hosted (e.g. owner-private) lessons
);

CREATE TABLE IF NOT EXISTS enrollments (
  account_id TEXT NOT NULL REFERENCES accounts(id),
  class_id TEXT NOT NULL REFERENCES classes(id),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, class_id)
);

CREATE TABLE IF NOT EXISTS completions (
  account_id TEXT NOT NULL REFERENCES accounts(id),
  lesson_id TEXT NOT NULL REFERENCES lessons(id),
  completed_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, lesson_id)
);

-- One save per account. revision only ever goes up; a write must name the
-- revision it was based on, so an older client (or an app rollback) can never
-- overwrite a newer save.
CREATE TABLE IF NOT EXISTS saves (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id),
  revision INTEGER NOT NULL,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS save_history (
  account_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, revision)
);

CREATE TABLE IF NOT EXISTS schema_migrations (
  name TEXT PRIMARY KEY,
  applied_at INTEGER NOT NULL
);
