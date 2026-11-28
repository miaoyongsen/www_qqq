UPDATE market_source_configs SET enabled=0 WHERE id IN ('coinbase_crypto','kraken_crypto');
INSERT OR IGNORE INTO market_source_configs(id,name,market,adapter,url_template,enabled,priority,updated_at) VALUES
('coinpaprika_crypto','CoinPaprika USD','CRYPTO','coinpaprika','https://api.coinpaprika.com/v1/tickers/{symbol}',1,10,datetime('now')),
('coingecko_crypto','CoinGecko USD','CRYPTO','coingecko','https://api.coingecko.com/api/v3/simple/price?ids={symbol}&vs_currencies=usd&include_last_updated_at=true',1,20,datetime('now'));
