ALTER TABLE assets ADD COLUMN asset_type TEXT NOT NULL DEFAULT '证券';
CREATE INDEX IF NOT EXISTS idx_assets_type ON assets(asset_type);
