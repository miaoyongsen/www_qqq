ALTER TABLE assets ADD COLUMN sector TEXT NOT NULL DEFAULT '未分类';
CREATE INDEX IF NOT EXISTS idx_assets_sector ON assets(sector);
