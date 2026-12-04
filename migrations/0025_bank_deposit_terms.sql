-- Store bank deposit terms on the asset itself; the valuation is derived daily.
ALTER TABLE assets ADD COLUMN deposit_start_date TEXT;
ALTER TABLE assets ADD COLUMN deposit_end_date TEXT;
ALTER TABLE assets ADD COLUMN deposit_annual_rate TEXT;
