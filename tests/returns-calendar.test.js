import test from 'node:test';
import assert from 'node:assert/strict';
import {buildReturnsCalendar} from '../src/returns-calendar.js';

test('same-day snapshot, flows, realized trades and dividends appear in one row', () => {
  const snapshot = {day:'2026-12-20',total:'12000.1234',daily_pnl:'42.0100',external_flow:'200.0000',capture_mode:'scheduled',created_at:'2026-12-20T15:50:00Z',refresh_note:''};
  const dividend = {day:snapshot.day,name:'Stock',currency:'USD',net_amount:'5.1234'};
  const trade = {day:snapshot.day,name:'Stock',currency:'USD',realized_pnl:'10.0000'};
  const flow = {day:snapshot.day,amount:'200.0000',note:'Deposit'};
  const rows = buildReturnsCalendar([snapshot],[dividend],[trade],[flow]);
  assert.equal(rows.length,1);
  assert.deepEqual(rows[0],{day:snapshot.day,dividends:[dividend],realized:[trade],flows:[flow],snapshot:snapshot.total,daily_pnl:snapshot.daily_pnl,snapshot_detail:{external_flow:snapshot.external_flow,capture_mode:snapshot.capture_mode,created_at:snapshot.created_at,refresh_note:snapshot.refresh_note}});
});

test('event-only dates have no fabricated snapshot, and snapshot-only dates are retained', () => {
  const flow = {day:'2026-12-18',amount:'100',note:'Deposit'};
  const snapshot = {day:'2026-12-20',total:'0',daily_pnl:null,external_flow:'0',capture_mode:'manual',created_at:'2026-12-20T06:00:00Z',refresh_note:'Partial refresh'};
  const rows = buildReturnsCalendar([snapshot],[],[],[flow]);
  assert.deepEqual(rows.map(x=>x.day),['2026-12-18','2026-12-20']);
  assert.equal(rows[0].snapshot,null);
  assert.equal(rows[0].daily_pnl,null);
  assert.equal(rows[0].snapshot_detail,null);
  assert.equal(rows[1].snapshot,'0');
  assert.equal(rows[1].daily_pnl,null);
  assert.equal(rows[1].snapshot_detail.capture_mode,'manual');
  assert.equal(rows[1].snapshot_detail.refresh_note,'Partial refresh');
  assert.deepEqual(rows[1].flows,[]);
});
