INSERT OR IGNORE INTO settings(key,value) SELECT 'year_start:' || strftime('%Y','now','+8 hours'),value FROM settings WHERE key='year_start' AND trim(value)<>'';
DELETE FROM settings WHERE key='year_start';
