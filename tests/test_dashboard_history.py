import sqlite3
import unittest
from pathlib import Path

MIGRATION = Path(__file__).resolve().parents[1] / "migrations" / "0026_dashboard_quote_history.sql"

class DashboardQuoteHistoryTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("""CREATE TABLE quotes(market TEXT, symbol TEXT, currency TEXT, price TEXT, quoted_at TEXT, fetched_at TEXT, source TEXT, quality TEXT, previous_close TEXT, PRIMARY KEY(market,symbol))""")
        self.write_quote("FX", "USD", "CNY", "6.7000", "2026-12-20T08:00:00Z")
        self.db.executescript(MIGRATION.read_text(encoding="utf-8"))

    def tearDown(self):
        self.db.close()

    def write_quote(self, market, symbol, currency, price, at):
        self.db.execute("""INSERT INTO quotes VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(market,symbol) DO UPDATE SET price=excluded.price,quoted_at=excluded.quoted_at,fetched_at=excluded.fetched_at""", (market,symbol,currency,price,at,at,"test","daily_reference",None))

    def test_seed_and_record_latest_price_per_beijing_quote_day(self):
        self.write_quote("FX","USD","CNY","6.7012","2026-12-20T10:00:00Z")
        self.write_quote("FX","USD","CNY","6.6999","2026-12-20T09:00:00Z")
        self.write_quote("FX","USD","CNY","6.7100","2026-12-20T17:00:00Z")
        rows=self.db.execute("SELECT day,price FROM dashboard_quote_history ORDER BY day").fetchall()
        self.assertEqual(rows,[("2026-12-20","6.7012"),("2026-12-21","6.7100")])

    def test_only_watch_quotes_are_saved_and_us_alias_canonicalized(self):
        self.write_quote("CN","SH600900","CNY","20","2026-12-21T07:00:00Z")
        self.write_quote("US","QQQM.US","USD","250","2026-12-21T15:00:00Z")
        self.write_quote("US","QQQM","USD","251","2026-12-21T15:01:00Z")
        rows=self.db.execute("SELECT symbol,price FROM dashboard_quote_history WHERE market<>'FX'").fetchall()
        self.assertEqual(rows,[("QQQM","251")])
