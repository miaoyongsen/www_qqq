ALTER TABLE trades ADD COLUMN before_quantity TEXT;
ALTER TABLE trades ADD COLUMN before_cost TEXT;
ALTER TABLE trades ADD COLUMN before_cash_quantity TEXT;

CREATE TABLE IF NOT EXISTS fund_changes (
  id TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  created_at TEXT NOT NULL,
  action TEXT NOT NULL,
  category TEXT NOT NULL,
  entity_id TEXT,
  entity_name TEXT NOT NULL DEFAULT '',
  account TEXT NOT NULL DEFAULT '',
  currency TEXT NOT NULL DEFAULT 'CNY',
  amount_before TEXT,
  amount_after TEXT,
  amount_delta TEXT NOT NULL DEFAULT '0',
  quantity_before TEXT,
  quantity_after TEXT,
  description TEXT NOT NULL DEFAULT '',
  reference_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_fund_changes_day ON fund_changes(day DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_fund_changes_reference ON fund_changes(reference_id, category);

-- Bring forward historical money records where the original operation time is available.
INSERT OR IGNORE INTO fund_changes
(id,day,created_at,action,category,entity_id,entity_name,account,currency,amount_delta,description,reference_id)
SELECT 'legacy-trade-'||t.id,t.day,t.created_at,'历史录入','证券交易',t.asset_id,a.name,a.account,a.currency,
       COALESCE(t.cash_change,'0'),
       (CASE WHEN t.side='BUY' THEN '买入 ' ELSE '卖出 ' END)||t.quantity||' 股，成交价 '||t.price||'，手续费 '||t.fee,
       t.id
FROM trades t JOIN assets a ON a.id=t.asset_id;

INSERT OR IGNORE INTO fund_changes
(id,day,created_at,action,category,entity_id,entity_name,account,currency,amount_delta,description,reference_id)
SELECT 'legacy-dividend-'||d.id,d.day,d.created_at,'历史录入','现金分红',d.asset_id,a.name,a.account,d.currency,
       d.net_amount,'税前分红 '||d.gross_amount||'，税费 '||d.tax_amount||'，税后到账 '||d.net_amount,d.id
FROM dividends d JOIN assets a ON a.id=d.asset_id;

INSERT OR IGNORE INTO fund_changes
(id,day,created_at,action,category,entity_id,entity_name,account,currency,amount_delta,description,reference_id)
SELECT 'legacy-transfer-'||t.id,t.day,t.created_at,'历史录入','账户划转',t.from_asset_id,
       f.name||' → '||a.name,f.account,t.currency,CASE WHEN t.fee IS NULL OR CAST(t.fee AS REAL)=0 THEN '0' ELSE '-'||t.fee END,
       '账户内部划转 '||t.amount||'，手续费 '||t.fee||'；转入账户 '||a.account,t.id
FROM cash_transfers t JOIN assets f ON f.id=t.from_asset_id JOIN assets a ON a.id=t.to_asset_id;

INSERT OR IGNORE INTO fund_changes
(id,day,created_at,action,category,entity_id,entity_name,account,currency,amount_delta,description,reference_id)
SELECT 'legacy-flow-'||f.id,f.day,COALESCE(f.day||'T00:00:00.000Z',f.day),'历史录入','外部资金流',f.id,
       '外部资金流','', 'CNY',f.amount,COALESCE(f.note,''),f.id
FROM flows f;
