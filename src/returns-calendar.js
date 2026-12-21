// Merge snapshot metadata and registered events by their existing Beijing date.
// Do not synthesize valuations or recompute historical daily returns.
export function buildReturnsCalendar(snapshots, dividends, realized, flows) {
  const events = new Map();
  const entry = day => {
    if (!events.has(day)) events.set(day, {day, dividends: [], realized: [], flows: [], snapshot: null, daily_pnl: null, snapshot_detail: null});
    return events.get(day);
  };
  for (const item of dividends) entry(item.day).dividends.push(item);
  for (const item of realized) entry(item.day).realized.push(item);
  for (const item of flows) entry(item.day).flows.push(item);
  for (const item of snapshots) {
    const row = entry(item.day);
    row.snapshot = item.total;
    row.daily_pnl = item.daily_pnl;
    row.snapshot_detail = {
      external_flow: item.external_flow,
      capture_mode: item.capture_mode,
      created_at: item.created_at,
      refresh_note: item.refresh_note
    };
  }
  return [...events.values()].sort((a,b) => a.day.localeCompare(b.day));
}
