ALTER TABLE snapshots ADD COLUMN daily_pnl TEXT;
ALTER TABLE snapshots ADD COLUMN external_flow TEXT;
ALTER TABLE snapshots ADD COLUMN capture_mode TEXT NOT NULL DEFAULT 'manual';
ALTER TABLE snapshots ADD COLUMN refresh_note TEXT;
