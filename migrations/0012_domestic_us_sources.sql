DELETE FROM market_source_configs WHERE id IN ('alpaca_us','yahoo_us','yahoo2_us','stooq_us');
INSERT OR IGNORE INTO market_source_configs(id,name,market,adapter,url_template,enabled,priority,updated_at) VALUES
('sina_us','新浪财经美股（含延长时段字段）','US','sina','https://hq.sinajs.cn/list={sina_symbol}',1,10,datetime('now')),
('tencent_us','腾讯财经美股','US','tencent','https://qt.gtimg.cn/q={symbol}',1,20,datetime('now')),
('eastmoney_us','东方财富美股 Nasdaq','US','eastmoney','https://push2.eastmoney.com/api/qt/stock/get?secid={secid}&fields=f43,f59,f60,f86,f57',1,30,datetime('now')),
('eastmoney_us_etf','东方财富美股 ETF','US','eastmoney','https://push2.eastmoney.com/api/qt/stock/get?secid=107.{symbol}&fields=f43,f59,f60,f86,f57',1,40,datetime('now')),
('eastmoney_us_nyse','东方财富美股 NYSE','US','eastmoney','https://push2.eastmoney.com/api/qt/stock/get?secid=106.{symbol}&fields=f43,f59,f60,f86,f57',1,50,datetime('now'));
