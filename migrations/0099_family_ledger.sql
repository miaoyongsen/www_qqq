CREATE TABLE IF NOT EXISTS family_entries (
 id TEXT PRIMARY KEY, day TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('expense','income','refund','transfer')),
 category TEXT NOT NULL, amount_cents INTEGER NOT NULL CHECK(amount_cents>0 AND amount_cents<=100000000000),
 note TEXT NOT NULL DEFAULT '', member TEXT NOT NULL, source TEXT NOT NULL, created_at TEXT NOT NULL, voided_at TEXT
);
CREATE INDEX IF NOT EXISTS family_entries_day ON family_entries(day,kind);
CREATE TABLE IF NOT EXISTS family_budgets (
 period TEXT NOT NULL CHECK(period IN ('week','month','year')), category TEXT NOT NULL,
 amount_cents INTEGER NOT NULL CHECK(amount_cents>0 AND amount_cents<=100000000000),
 PRIMARY KEY(period,category)
);
CREATE TABLE IF NOT EXISTS family_wechat_receipts (
 msgid TEXT PRIMARY KEY, reply TEXT NOT NULL, created_at TEXT NOT NULL
);
