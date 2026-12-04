-- Cash accounts have a currency, not a market ticker. Remove stale ticker values from legacy cash rows.
UPDATE assets SET symbol = '' WHERE market = 'CASH';
