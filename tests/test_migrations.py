import sqlite3
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

class MigrationTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("PRAGMA foreign_keys=ON")
        for migration in sorted((ROOT / "migrations").glob("*.sql")):
            self.db.executescript(migration.read_text(encoding="utf-8"))
        self.db.execute(
            "INSERT INTO assets(id,name,market,symbol,currency,quantity,cost,account,manual_price,version) VALUES(?,?,?,?,?,?,?,?,?,?)",
            ("stock", "Stock", "CN", "SH600900", "CNY", "10", "10", "Broker", None, 0),
        )
        self.db.execute(
            "INSERT INTO assets(id,name,market,symbol,currency,quantity,cost,account,manual_price,version) VALUES(?,?,?,?,?,?,?,?,?,?)",
            ("cash", "Cash", "CASH", "", "CNY", "1000", "0", "Broker", "1", 0),
        )
        self.db.commit()

    def tearDown(self):
        self.db.close()

    def test_migrations_create_ledger_tables_and_version_column(self):
        tables = {r[0] for r in self.db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        self.assertTrue({"trades", "dividends", "cash_transfers", "market_source_configs", "source_quotes", "dividend_events"}.issubset(tables))
        columns = {r[1] for r in self.db.execute("PRAGMA table_info(assets)")}
        self.assertIn("version", columns)
        self.assertIn("asset_type", columns)
        self.assertIn("sector", columns)
        quote_columns = {r[1] for r in self.db.execute("PRAGMA table_info(quotes)")}
        self.assertIn("previous_close", quote_columns)
        sources = {r[0] for r in self.db.execute("SELECT id FROM market_source_configs")}
        self.assertIn("sina_cn", sources)
        self.assertNotIn("yahoo2_us", sources)
        self.assertNotIn("stooq_us", sources)
        self.assertTrue({"sina_us","tencent_us","eastmoney_us","eastmoney_us_etf","eastmoney_us_nyse"}.issubset(sources))
        self.assertIn("login_sessions", tables)
        self.assertIn("eastmoney_fund_nav", sources)
        self.assertIn("tencent_cn", sources)
        self.assertIn("frankfurter_fx", sources)
        holidays = {r[0] for r in self.db.execute("SELECT market FROM market_holidays")}
        self.assertTrue({"CN", "HK", "US"}.issubset(holidays))
        self.assertEqual(self.db.execute("SELECT close_minute FROM market_holidays WHERE market='US' AND day='2026-11-27'").fetchone()[0], 780)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM market_holidays WHERE market='HK' AND day LIKE '2027-%'").fetchone()[0], 13)
        self.assertEqual(self.db.execute("SELECT kind FROM market_holidays WHERE market='US' AND day='2027-11-26'").fetchone()[0], "early_close")

    def test_trade_guard_accepts_matching_versions(self):
        self.db.execute("UPDATE assets SET quantity='12',cost='11',version=1 WHERE id='stock' AND version=0")
        self.db.execute("UPDATE assets SET quantity='959',version=1 WHERE id='cash' AND version=0")
        self.db.execute(
            "INSERT INTO trades(id,asset_id,day,side,quantity,price,fee,realized_pnl,note,created_at,cash_asset_id,cash_change,asset_version_after,cash_version_after) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            ("t1", "stock", "2026-11-28", "BUY", "2", "20", "1", "0", "", "now", "cash", "-41", 1, 1),
        )
        self.db.commit()
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM trades").fetchone()[0], 1)

    def test_trade_guard_rejects_stale_versions(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                "INSERT INTO trades(id,asset_id,day,side,quantity,price,fee,realized_pnl,note,created_at,cash_asset_id,cash_change,asset_version_after,cash_version_after) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                ("t2", "stock", "2026-11-28", "BUY", "2", "20", "1", "0", "", "now", "cash", "-41", 9, 9),
            )

    def test_cash_transfer_guard_rejects_stale_versions(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                "INSERT INTO cash_transfers(id,day,from_asset_id,to_asset_id,currency,amount,fee,note,created_at,from_version_after,to_version_after) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                ("x1", "2026-11-28", "cash", "cash2", "CNY", "10", "0", "", "now", 1, 1),
            )

if __name__ == "__main__":
    unittest.main()
