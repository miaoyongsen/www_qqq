-- Margin principal only. Interest is intentionally excluded from this application ledger.
CREATE TABLE IF NOT EXISTS margin_accounts (
  id TEXT PRIMARY KEY,
  account_name TEXT NOT NULL,
  broker_name TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD' CHECK(currency='USD'),
  cash_asset_id TEXT NOT NULL,
  loan_asset_id TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
  created_at TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  UNIQUE(account_name,currency),
  FOREIGN KEY(cash_asset_id) REFERENCES assets(id) ON DELETE RESTRICT,
  FOREIGN KEY(loan_asset_id) REFERENCES assets(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_margin_accounts_enabled ON margin_accounts(enabled,account_name);

CREATE TABLE IF NOT EXISTS margin_transactions (
  id TEXT PRIMARY KEY,
  margin_account_id TEXT NOT NULL,
  day TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('OPENING','BORROW','REPAY','TRADE_BORROW','TRADE_REPAY','REVERSAL')),
  amount TEXT NOT NULL,
  principal_before TEXT NOT NULL,
  principal_after TEXT NOT NULL,
  reference_id TEXT,
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY(margin_account_id) REFERENCES margin_accounts(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_margin_transactions_day ON margin_transactions(day DESC,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_margin_transactions_account ON margin_transactions(margin_account_id,day DESC);

ALTER TABLE trades ADD COLUMN margin_account_id TEXT;
ALTER TABLE trades ADD COLUMN loan_asset_id TEXT;
ALTER TABLE trades ADD COLUMN loan_change TEXT NOT NULL DEFAULT '0';
ALTER TABLE trades ADD COLUMN before_loan_quantity TEXT;
ALTER TABLE trades ADD COLUMN loan_version_after INTEGER;

CREATE TRIGGER IF NOT EXISTS trades_margin_guard
BEFORE INSERT ON trades
WHEN NEW.margin_account_id IS NOT NULL AND (
  NOT EXISTS(SELECT 1 FROM margin_accounts WHERE id=NEW.margin_account_id AND loan_asset_id=NEW.loan_asset_id)
  OR NOT EXISTS(SELECT 1 FROM assets WHERE id=NEW.loan_asset_id AND version=NEW.loan_version_after)
)
BEGIN
  SELECT RAISE(ABORT, '融资账户或融资负债已变化，请刷新后重试');
END;
