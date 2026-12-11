-- m003: per-account planner (class schedule, assignments, exams, events, grades).
-- Private to its account. New table only, so this file re-applies safely.
CREATE TABLE IF NOT EXISTS planner_items (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  kind TEXT NOT NULL,            -- class | assignment | exam | event
  course TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  at INTEGER NOT NULL,           -- start (class/event/exam) or due time (assignment), ms
  end_at INTEGER,
  repeat TEXT NOT NULL DEFAULT '', -- '' | weekly
  until_at INTEGER,
  location TEXT NOT NULL DEFAULT '',
  weight REAL,                   -- % of the course grade
  score REAL,
  out_of REAL,
  done INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  ext_id TEXT,                   -- source id for re-runnable imports
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS planner_by_account ON planner_items (account_id, at);
CREATE UNIQUE INDEX IF NOT EXISTS planner_ext ON planner_items (account_id, ext_id) WHERE ext_id IS NOT NULL;
