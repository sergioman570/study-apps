-- m002: learner profiles, catalog metadata, join codes, owner-only archive.
-- New side tables only (no ALTER), so this file re-applies safely.
CREATE TABLE IF NOT EXISTS profiles (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id),
  display_name TEXT,
  school TEXT,
  program TEXT,
  level TEXT,                              -- highschool | college | university | other
  updated_at INTEGER NOT NULL
);

-- Catalog facts about a class. access: public (default) | code (join with code) |
-- draft (owner/admins only, not QA-cleared) | personal (a learner's own class).
CREATE TABLE IF NOT EXISTS class_meta (
  class_id TEXT PRIMARY KEY REFERENCES classes(id),
  access TEXT NOT NULL DEFAULT 'public',
  join_code TEXT,
  subject TEXT,
  family TEXT,
  level TEXT,
  tags TEXT,                               -- space-separated, used for recommendations
  status TEXT NOT NULL DEFAULT 'CLEARED',  -- CLEARED | DRAFT
  icon TEXT,
  item_count INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS class_meta_code ON class_meta(join_code) WHERE join_code IS NOT NULL;

-- Owner-only archive of what the owner had in Study Hub (cloud backup and
-- private files). Never returned to anyone but the owner account.
CREATE TABLE IF NOT EXISTS owner_vault (
  key TEXT PRIMARY KEY,
  owner_account_id TEXT REFERENCES accounts(id),
  data TEXT NOT NULL,
  source TEXT,
  imported_at INTEGER NOT NULL
);
