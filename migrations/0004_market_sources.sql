CREATE TABLE IF NOT EXISTS market_source_configs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  market TEXT NOT NULL,
  adapter TEXT NOT NULL,
  url_template TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
  priority INTEGER NOT NULL DEFAULT 100,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_market_source_configs_market ON market_source_configs(market,enabled,priority);
CREATE TABLE IF NOT EXISTS source_quotes (
  market TEXT NOT NULL,
  symbol TEXT NOT NULL,
  source_id TEXT NOT NULL,
  source_name TEXT NOT NULL,
  currency TEXT NOT NULL,
  price TEXT NOT NULL,
  quoted_at TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  quality TEXT NOT NULL,
  PRIMARY KEY(market,symbol,source_id)
);
CREATE INDEX IF NOT EXISTS idx_source_quotes_symbol ON source_quotes(market,symbol,quoted_at DESC);
INSERT OR IGNORE INTO market_source_configs(id,name,market,adapter,url_template,enabled,priority,updated_at) VALUES
('tencent_cn','腾讯财经','CN','tencent','https://qt.gtimg.cn/q={symbol}',1,10,datetime('now')),
('eastmoney_cn','东方财富','CN','eastmoney','https://push2.eastmoney.com/api/qt/stock/get?secid={secid}&fields=f43,f59,f86',1,20,datetime('now')),
('yahoo_cn','Yahoo Finance','CN','yahoo','https://query1.finance.yahoo.com/v8/finance/chart/{yahoo_symbol}?interval=1m&range=1d',1,30,datetime('now')),
('sina_cn','新浪财经（新增）','CN','sina','https://hq.sinajs.cn/list={sina_symbol}',1,40,datetime('now')),
('tencent_hk','腾讯财经','HK','tencent','https://qt.gtimg.cn/q={symbol}',1,10,datetime('now')),
('eastmoney_hk','东方财富','HK','eastmoney','https://push2.eastmoney.com/api/qt/stock/get?secid={secid}&fields=f43,f59,f86',1,20,datetime('now')),
('yahoo_hk','Yahoo Finance','HK','yahoo','https://query1.finance.yahoo.com/v8/finance/chart/{yahoo_symbol}?interval=1m&range=1d',1,30,datetime('now')),
('alpaca_us','Alpaca IEX','US','alpaca','https://data.alpaca.markets/v2/stocks/{symbol}/trades/latest?feed=iex',1,10,datetime('now')),
('yahoo_us','Yahoo Finance','US','yahoo','https://query1.finance.yahoo.com/v8/finance/chart/{yahoo_symbol}?interval=1m&range=1d',1,20,datetime('now')),
('frankfurter_fx','Frankfurter 汇率','FX','frankfurter','https://api.frankfurter.dev/v1/latest?base={symbol}&symbols=CNY',1,10,datetime('now'));
