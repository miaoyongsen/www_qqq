-- Financing is stored against each US-listed security, not in a separate menu/account.
ALTER TABLE assets ADD COLUMN financed_amount TEXT NOT NULL DEFAULT '0';
ALTER TABLE trades ADD COLUMN before_financed_amount TEXT NOT NULL DEFAULT '0';

CREATE TRIGGER IF NOT EXISTS assets_financed_market_guard_insert
BEFORE INSERT ON assets
WHEN CAST(NEW.financed_amount AS REAL) <> 0
 AND (NEW.market <> 'US' OR NEW.currency <> 'USD' OR COALESCE(NEW.asset_type,'证券') NOT IN ('证券','场内ETF'))
BEGIN
  SELECT RAISE(ABORT, '融资金额仅适用于美元计价的美股证券/场内ETF');
END;

CREATE TRIGGER IF NOT EXISTS assets_financed_market_guard_update
BEFORE UPDATE OF market,currency,asset_type,financed_amount ON assets
WHEN CAST(NEW.financed_amount AS REAL) <> 0
 AND (NEW.market <> 'US' OR NEW.currency <> 'USD' OR COALESCE(NEW.asset_type,'证券') NOT IN ('证券','场内ETF'))
BEGIN
  SELECT RAISE(ABORT, '融资金额仅适用于美元计价的美股证券/场内ETF');
END;

DROP TRIGGER IF EXISTS trades_delete_guard;
CREATE TRIGGER trades_delete_guard
BEFORE DELETE ON trades
WHEN OLD.cash_asset_id IS NOT NULL AND OLD.before_quantity IS NOT NULL AND (
  NOT EXISTS(
    SELECT 1 FROM assets
    WHERE id=OLD.asset_id
      AND version=OLD.asset_version_after+1
      AND quantity=OLD.before_quantity
      AND cost=OLD.before_cost
      AND financed_amount=OLD.before_financed_amount
  )
  OR NOT EXISTS(
    SELECT 1 FROM assets
    WHERE id=OLD.cash_asset_id
      AND version=OLD.cash_version_after+1
      AND quantity=OLD.before_cash_quantity
  )
  OR (OLD.margin_account_id IS NOT NULL AND NOT EXISTS(
    SELECT 1 FROM assets
    WHERE id=OLD.loan_asset_id
      AND version=OLD.loan_version_after+1
      AND quantity=OLD.before_loan_quantity
  ))
)
BEGIN
  SELECT RAISE(ABORT, '交易关联余额已变化，拒绝删除');
END;
