CREATE TABLE IF NOT EXISTS trades (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL,
  day TEXT NOT NULL,
  side TEXT NOT NULL CHECK(side IN ('BUY','SELL')),
  quantity TEXT NOT NULL,
  price TEXT NOT NULL,
  fee TEXT NOT NULL DEFAULT '0',
  realized_pnl TEXT NOT NULL DEFAULT '0',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY(asset_id) REFERENCES assets(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_trades_day ON trades(day DESC);
CREATE INDEX IF NOT EXISTS idx_trades_asset ON trades(asset_id, day);
CREATE TABLE IF NOT EXISTS dividends (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL,
  day TEXT NOT NULL,
  currency TEXT NOT NULL,
  gross_amount TEXT NOT NULL,
  tax_amount TEXT NOT NULL DEFAULT '0',
  net_amount TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY(asset_id) REFERENCES assets(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_dividends_day ON dividends(day DESC);
CREATE INDEX IF NOT EXISTS idx_dividends_asset ON dividends(asset_id, day);
