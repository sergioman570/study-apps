-- m004: support tickets (ideas, bugs, complaints, questions). Kept apart from study data.
-- New table only, so this file re-applies safely. Stable ids (tkt_...) for a later Ops Desk feed.
CREATE TABLE IF NOT EXISTS tickets (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  kind TEXT NOT NULL CHECK (kind IN ('idea','bug','complaint','question','other')),
  title TEXT NOT NULL,
  details TEXT NOT NULL,
  reply_ok INTEGER NOT NULL DEFAULT 1,      -- user is fine getting a reply in the app
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','done')),
  staff_note TEXT NOT NULL DEFAULT '',      -- reply shown to the user
  app_version TEXT NOT NULL DEFAULT '',
  platform TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  handled_by TEXT
);
CREATE INDEX IF NOT EXISTS tickets_by_account ON tickets (account_id, created_at);
CREATE INDEX IF NOT EXISTS tickets_by_status ON tickets (status, created_at);

-- Owner controls per account (suspend + private staff note). Separate table so accounts stays untouched.
CREATE TABLE IF NOT EXISTS account_flags (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id),
  suspended_at INTEGER,
  suspended_by TEXT,
  note TEXT NOT NULL DEFAULT '',            -- staff-only note about the account
  updated_at INTEGER NOT NULL
);
