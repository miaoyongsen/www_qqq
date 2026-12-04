-- Store financing directly on each US USD position; no separate financing account is required.
ALTER TABLE assets ADD COLUMN margin_principal TEXT NOT NULL DEFAULT '0';
