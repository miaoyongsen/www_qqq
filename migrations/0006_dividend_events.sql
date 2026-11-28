CREATE TABLE IF NOT EXISTS dividend_events (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL,
  ex_date TEXT NOT NULL,
  pay_date TEXT NOT NULL,
  currency TEXT NOT NULL,
  per_share TEXT NOT NULL,
  expected_shares TEXT NOT NULL,
  expected_gross TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'planned' CHECK(status IN ('planned','paid','cancelled')),
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY(asset_id) REFERENCES assets(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_dividend_events_dates ON dividend_events(pay_date,ex_date);
CREATE INDEX IF NOT EXISTS idx_dividend_events_asset ON dividend_events(asset_id,ex_date);
