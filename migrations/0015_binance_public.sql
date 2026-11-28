UPDATE market_source_configs SET enabled=0 WHERE market='CRYPTO';
INSERT OR IGNORE INTO market_source_configs(id,name,market,adapter,url_template,enabled,priority,updated_at) VALUES ('binance_public_crypto','Binance 公共行情（USDT≈USD估值）','CRYPTO','binance_public','https://data-api.binance.vision/api/v3/ticker/24hr?symbol={symbol}USDT',1,10,datetime('now'));
