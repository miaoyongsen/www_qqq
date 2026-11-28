ALTER TABLE assets ADD COLUMN version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE trades ADD COLUMN cash_asset_id TEXT;
ALTER TABLE trades ADD COLUMN cash_change TEXT;
ALTER TABLE trades ADD COLUMN asset_version_after INTEGER;
ALTER TABLE trades ADD COLUMN cash_version_after INTEGER;
ALTER TABLE dividends ADD COLUMN cash_asset_id TEXT;
ALTER TABLE dividends ADD COLUMN asset_version_after INTEGER;
ALTER TABLE dividends ADD COLUMN cash_version_after INTEGER;
CREATE TABLE IF NOT EXISTS cash_transfers (
  id TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  from_asset_id TEXT NOT NULL,
  to_asset_id TEXT NOT NULL,
  currency TEXT NOT NULL,
  amount TEXT NOT NULL,
  fee TEXT NOT NULL DEFAULT '0',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  from_version_after INTEGER,
  to_version_after INTEGER,
  FOREIGN KEY(from_asset_id) REFERENCES assets(id) ON DELETE RESTRICT,
  FOREIGN KEY(to_asset_id) REFERENCES assets(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_cash_transfers_day ON cash_transfers(day DESC);
CREATE TRIGGER IF NOT EXISTS trades_cash_guard
BEFORE INSERT ON trades
WHEN NEW.cash_asset_id IS NOT NULL AND (
  NOT EXISTS(SELECT 1 FROM assets WHERE id=NEW.asset_id AND version=NEW.asset_version_after)
  OR NOT EXISTS(SELECT 1 FROM assets WHERE id=NEW.cash_asset_id AND version=NEW.cash_version_after)
)
BEGIN
  SELECT RAISE(ABORT, '持仓或现金账户已变化，请刷新后重试');
END;
CREATE TRIGGER IF NOT EXISTS dividends_cash_guard
BEFORE INSERT ON dividends
WHEN NEW.cash_asset_id IS NOT NULL AND (
  NOT EXISTS(SELECT 1 FROM assets WHERE id=NEW.asset_id AND version=NEW.asset_version_after)
  OR NOT EXISTS(SELECT 1 FROM assets WHERE id=NEW.cash_asset_id AND version=NEW.cash_version_after)
)
BEGIN
  SELECT RAISE(ABORT, '持仓或现金账户已变化，请刷新后重试');
END;
CREATE TRIGGER IF NOT EXISTS cash_transfers_guard
BEFORE INSERT ON cash_transfers
WHEN NOT EXISTS(SELECT 1 FROM assets WHERE id=NEW.from_asset_id AND version=NEW.from_version_after)
 OR NOT EXISTS(SELECT 1 FROM assets WHERE id=NEW.to_asset_id AND version=NEW.to_version_after)
BEGIN
  SELECT RAISE(ABORT, '现金账户已变化，请刷新后重试');
END;
