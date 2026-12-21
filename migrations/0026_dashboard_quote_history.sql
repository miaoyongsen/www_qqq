-- Preserve only the four public dashboard watch quotes, keyed by their actual Beijing quote date.
CREATE TABLE IF NOT EXISTS dashboard_quote_history (
  market TEXT NOT NULL,
  symbol TEXT NOT NULL,
  day TEXT NOT NULL,
  currency TEXT NOT NULL,
  price TEXT NOT NULL,
  quoted_at TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  source TEXT,
  quality TEXT,
  previous_close TEXT,
  PRIMARY KEY (market,symbol,day)
);
CREATE INDEX IF NOT EXISTS dashboard_quote_history_day_idx ON dashboard_quote_history(day);
INSERT INTO dashboard_quote_history(market,symbol,day,currency,price,quoted_at,fetched_at,source,quality,previous_close) SELECT q.market,CASE WHEN q.market='US' THEN 'QQQM' ELSE q.symbol END,date(q.quoted_at,'+8 hours'),q.currency,q.price,q.quoted_at,q.fetched_at,q.source,q.quality,q.previous_close FROM quotes q WHERE ((q.market='FX' AND q.symbol='USD' AND q.currency='CNY') OR (q.market='US' AND q.symbol IN ('QQQM','QQQM.US') AND q.currency='USD') OR (q.market='CRYPTO' AND q.symbol='BTC' AND q.currency='USD') OR (q.market='GOLD' AND q.symbol='AU9999' AND q.currency='CNY')) AND date(q.quoted_at,'+8 hours') IS NOT NULL AND CAST(q.price AS REAL)>0 ON CONFLICT(market,symbol,day) DO UPDATE SET currency=excluded.currency,price=excluded.price,quoted_at=excluded.quoted_at,fetched_at=excluded.fetched_at,source=excluded.source,quality=excluded.quality,previous_close=excluded.previous_close WHERE excluded.quoted_at>=dashboard_quote_history.quoted_at;
CREATE TRIGGER IF NOT EXISTS dashboard_quote_insert AFTER INSERT ON quotes WHEN ((NEW.market='FX' AND NEW.symbol='USD' AND NEW.currency='CNY') OR (NEW.market='US' AND NEW.symbol IN ('QQQM','QQQM.US') AND NEW.currency='USD') OR (NEW.market='CRYPTO' AND NEW.symbol='BTC' AND NEW.currency='USD') OR (NEW.market='GOLD' AND NEW.symbol='AU9999' AND NEW.currency='CNY')) AND date(NEW.quoted_at,'+8 hours') IS NOT NULL AND CAST(NEW.price AS REAL)>0 BEGIN
  INSERT INTO dashboard_quote_history(market,symbol,day,currency,price,quoted_at,fetched_at,source,quality,previous_close) VALUES(NEW.market,CASE WHEN NEW.market='US' THEN 'QQQM' ELSE NEW.symbol END,date(NEW.quoted_at,'+8 hours'),NEW.currency,NEW.price,NEW.quoted_at,NEW.fetched_at,NEW.source,NEW.quality,NEW.previous_close) ON CONFLICT(market,symbol,day) DO UPDATE SET currency=excluded.currency,price=excluded.price,quoted_at=excluded.quoted_at,fetched_at=excluded.fetched_at,source=excluded.source,quality=excluded.quality,previous_close=excluded.previous_close WHERE excluded.quoted_at>=dashboard_quote_history.quoted_at;
END;
CREATE TRIGGER IF NOT EXISTS dashboard_quote_update AFTER UPDATE ON quotes WHEN ((NEW.market='FX' AND NEW.symbol='USD' AND NEW.currency='CNY') OR (NEW.market='US' AND NEW.symbol IN ('QQQM','QQQM.US') AND NEW.currency='USD') OR (NEW.market='CRYPTO' AND NEW.symbol='BTC' AND NEW.currency='USD') OR (NEW.market='GOLD' AND NEW.symbol='AU9999' AND NEW.currency='CNY')) AND date(NEW.quoted_at,'+8 hours') IS NOT NULL AND CAST(NEW.price AS REAL)>0 BEGIN
  INSERT INTO dashboard_quote_history(market,symbol,day,currency,price,quoted_at,fetched_at,source,quality,previous_close) VALUES(NEW.market,CASE WHEN NEW.market='US' THEN 'QQQM' ELSE NEW.symbol END,date(NEW.quoted_at,'+8 hours'),NEW.currency,NEW.price,NEW.quoted_at,NEW.fetched_at,NEW.source,NEW.quality,NEW.previous_close) ON CONFLICT(market,symbol,day) DO UPDATE SET currency=excluded.currency,price=excluded.price,quoted_at=excluded.quoted_at,fetched_at=excluded.fetched_at,source=excluded.source,quality=excluded.quality,previous_close=excluded.previous_close WHERE excluded.quoted_at>=dashboard_quote_history.quoted_at;
END;
