CREATE TABLE IF NOT EXISTS login_sessions (
 token_hash TEXT PRIMARY KEY,
 expires_at INTEGER NOT NULL,
 ip TEXT NOT NULL,
 password_version TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_login_sessions_expires ON login_sessions(expires_at);
INSERT OR IGNORE INTO market_source_configs(id,name,market,adapter,url_template,enabled,priority,updated_at) VALUES
('yahoo2_us','Yahoo Finance 备用','US','yahoo','https://query2.finance.yahoo.com/v8/finance/chart/{yahoo_symbol}?interval=1m&range=5d&includePrePost=true',1,25,datetime('now')),
('stooq_us','Stooq 日线备用','US','stooq','https://stooq.com/q/l/?s={symbol}.us&f=sd2t2ohlcv&h&e=csv',1,90,datetime('now'));
