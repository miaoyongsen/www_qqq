INSERT OR IGNORE INTO market_source_configs(id,name,market,adapter,url_template,enabled,priority,updated_at) VALUES
('coinbase_crypto','Coinbase USD','CRYPTO','coinbase','https://api.exchange.coinbase.com/products/{symbol}-USD/ticker',1,10,datetime('now')),
('kraken_crypto','Kraken USD','CRYPTO','kraken','https://api.kraken.com/0/public/Trades?pair={symbol}USD&count=1',1,20,datetime('now'));
