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
        self.assertTrue({"trades", "dividends", "cash_transfers", "market_source_configs", "source_quotes", "dividend_events", "fund_changes", "margin_accounts", "margin_transactions"}.issubset(tables))
        columns = {r[1] for r in self.db.execute("PRAGMA table_info(assets)")}
        self.assertIn("version", columns)
        self.assertIn("margin_principal", columns)
        self.assertTrue({"deposit_start_date", "deposit_end_date", "deposit_annual_rate"}.issubset(columns))
        trade_columns = {r[1] for r in self.db.execute("PRAGMA table_info(trades)")}
        self.assertTrue({"before_quantity", "before_cost", "before_cash_quantity", "margin_account_id", "loan_asset_id", "loan_change", "before_loan_quantity", "loan_version_after"}.issubset(trade_columns))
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

    def test_cash_symbol_migration_clears_legacy_ticker_without_touching_crypto(self):
        db = sqlite3.connect(":memory:")
        try:
            migrations = sorted((ROOT / "migrations").glob("*.sql"))
            for migration in migrations:
                if migration.name == "0024_clear_cash_asset_symbols.sql":
                    continue
                db.executescript(migration.read_text(encoding="utf-8"))
            db.executemany(
                "INSERT INTO assets(id,name,market,symbol,currency,quantity,cost,account,manual_price,version) VALUES(?,?,?,?,?,?,?,?,?,?)",
                [
                    ("legacy_cash", "余额", "CASH", "BTC", "CNY", "100", "0", "Broker", "1", 0),
                    ("real_btc", "Bitcoin", "CRYPTO", "BTC", "USD", "1", "50000", "Wallet", None, 0),
                ],
            )
            migration = ROOT / "migrations" / "0024_clear_cash_asset_symbols.sql"
            db.executescript(migration.read_text(encoding="utf-8"))
            self.assertEqual(db.execute("SELECT symbol FROM assets WHERE id='legacy_cash'").fetchone()[0], "")
            self.assertEqual(db.execute("SELECT symbol FROM assets WHERE id='real_btc'").fetchone()[0], "BTC")
        finally:
            db.close()

    def test_bank_deposit_terms_are_stored_on_assets(self):
        self.db.execute(
            "INSERT INTO assets(id,name,market,symbol,currency,quantity,cost,account,manual_price,version,asset_type,deposit_start_date,deposit_end_date,deposit_annual_rate) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            ("deposit", "定期存款", "DEPOSIT", "", "USD", "10000", "1", "Bank", None, 0, "银行存款", "2026-01-01", "2027-01-01", "2.5"),
        )
        row = self.db.execute(
            "SELECT market,currency,quantity,deposit_start_date,deposit_end_date,deposit_annual_rate FROM assets WHERE id='deposit'"
        ).fetchone()
        self.assertEqual(row, ("DEPOSIT", "USD", "10000", "2026-01-01", "2027-01-01", "2.5"))

    def test_asset_financing_defaults_to_zero_and_is_stored_per_position(self):
        self.db.execute(
            "INSERT INTO assets(id,name,market,symbol,currency,quantity,cost,account,manual_price,version) VALUES(?,?,?,?,?,?,?,?,?,?)",
            ("us", "QQQM", "US", "QQQM", "USD", "70", "251.06", "Broker", None, 0),
        )
        self.db.execute(
            "UPDATE assets SET margin_principal=? WHERE id=?",
            ("5000", "us"),
        )
        row = self.db.execute("SELECT margin_principal FROM assets WHERE id='us'").fetchone()
        self.assertEqual(row[0], "5000")
        default_row = self.db.execute("SELECT margin_principal FROM assets WHERE id='stock'").fetchone()
        self.assertEqual(default_row[0], "0")

    def test_margin_account_and_principal_ledger_are_created_without_interest_columns(self):
        margin_columns = {r[1] for r in self.db.execute("PRAGMA table_info(margin_accounts)")}
        transaction_columns = {r[1] for r in self.db.execute("PRAGMA table_info(margin_transactions)")}
        self.assertTrue({"account_name", "broker_name", "cash_asset_id", "loan_asset_id", "currency", "enabled"}.issubset(margin_columns))
        self.assertTrue({"type", "amount", "principal_before", "principal_after", "reference_id", "cash_asset_id", "loan_asset_id", "cash_version_after", "loan_version_after"}.issubset(transaction_columns))
        self.assertNotIn("interest", " ".join(margin_columns).lower())
        self.assertNotIn("interest", " ".join(transaction_columns).lower())

    def test_margin_trade_guard_checks_loan_asset_version(self):
        self.db.executemany("INSERT INTO assets(id,name,market,symbol,currency,quantity,cost,account,manual_price,version,asset_type) VALUES(?,?,?,?,?,?,?,?,?,?,?)", [("us_stock","QQQM","US","QQQM","USD","10","100","Margin","",1,"证券"),("usd_cash","USD Cash","CASH","","USD","0","0","Margin","1",1,"现金"),("usd_loan","券商融资负债","CASH","","USD","500","0","Margin","1",1,"负债")])
        self.db.execute("INSERT INTO margin_accounts(id,account_name,broker_name,currency,cash_asset_id,loan_asset_id,enabled,created_at) VALUES(?,?,?,?,?,?,?,?)", ("ma1","Margin","Other","USD","usd_cash","usd_loan",1,"now"))
        self.db.execute("INSERT INTO trades(id,asset_id,day,side,quantity,price,fee,realized_pnl,note,created_at,cash_asset_id,cash_change,asset_version_after,cash_version_after,before_quantity,before_cost,before_cash_quantity,margin_account_id,loan_asset_id,loan_change,before_loan_quantity,loan_version_after) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", ("mt1","us_stock","2026-12-05","BUY","5","100","0","0","","now","usd_cash","0",1,1,"5","100","500","ma1","usd_loan","500","0",1))
        self.db.commit()
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM trades WHERE id='mt1'").fetchone()[0], 1)
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO trades(id,asset_id,day,side,quantity,price,fee,realized_pnl,note,created_at,cash_asset_id,cash_change,asset_version_after,cash_version_after,before_quantity,before_cost,before_cash_quantity,margin_account_id,loan_asset_id,loan_change,before_loan_quantity,loan_version_after) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", ("mt2","us_stock","2026-12-05","BUY","1","100","0","0","","now","usd_cash","0",1,1,"10","100","0","ma1","usd_loan","100","500",9))

    def test_margin_transaction_guard_checks_both_balances(self):
        self.db.executemany("INSERT INTO assets(id,name,market,symbol,currency,quantity,cost,account,manual_price,version,asset_type) VALUES(?,?,?,?,?,?,?,?,?,?,?)", [("usd_cash2","USD Cash","CASH","","USD","100","0","Margin2","1",0,"现金"),("usd_loan2","券商融资负债","CASH","","USD","50","0","Margin2","1",0,"负债")])
        self.db.execute("INSERT INTO margin_accounts(id,account_name,broker_name,currency,cash_asset_id,loan_asset_id,enabled,created_at) VALUES(?,?,?,?,?,?,?,?)", ("ma2","Margin2","Other","USD","usd_cash2","usd_loan2",1,"now"))
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO margin_transactions(id,margin_account_id,day,type,amount,principal_before,principal_after,reference_id,description,created_at,cash_asset_id,loan_asset_id,cash_version_after,loan_version_after) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)", ("m2","ma2","2026-12-05","BORROW","100","50","150","m2","borrow","now","usd_cash2","usd_loan2",1,1))

    def test_fund_change_ledger_accepts_manual_adjustment(self):
        self.db.execute("INSERT INTO fund_changes(id,day,created_at,action,category,entity_name,currency,amount_before,amount_after,amount_delta,description) VALUES(?,?,?,?,?,?,?,?,?,?,?)", ("f1", "2026-12-04", "now", "手动调整", "资产金额调整", "Stock", "CNY", "100", "120", "20", "手动修改成本/数量；不含行情涨跌"))
        self.db.commit()
        row = self.db.execute("SELECT amount_delta,description FROM fund_changes WHERE id='f1'").fetchone()
        self.assertEqual(row[0], "20")
        self.assertIn("不含行情涨跌", row[1])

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
