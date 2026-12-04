import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateDeposit} from '../src/deposit.js';

test('bank deposit accrues simple interest by elapsed days',()=>{
  const result=calculateDeposit('10000','3.65','2026-01-01','2027-01-01','2026-01-11');
  assert.equal(result.term_days,365);
  assert.equal(result.accrued_days,10);
  assert.equal(result.accrued_interest,'10');
  assert.equal(result.current_value,'10010');
  assert.equal(result.maturity_amount,'10365');
  assert.equal(result.daily_interest,'1');
});

test('bank deposit accrual is zero before start and capped after maturity',()=>{
  const before=calculateDeposit('10000','3.65','2026-01-01','2027-01-01','2025-12-31');
  const after=calculateDeposit('10000','3.65','2026-01-01','2027-01-01','2027-02-01');
  assert.equal(before.accrued_interest,'0');
  assert.equal(before.daily_interest,'0');
  assert.equal(after.accrued_interest,'365');
  assert.equal(after.current_value,'10365');
  assert.equal(after.daily_interest,'0');
});

test('bank deposit rejects invalid dates and rates',()=>{
  assert.throws(()=>calculateDeposit('10000','2','2026-02-30','2027-01-01','2026-03-01'),/日期无效/);
  assert.throws(()=>calculateDeposit('10000','101','2026-01-01','2027-01-01','2026-01-02'),/年化利率/);
  assert.throws(()=>calculateDeposit('10000','2','2026-01-01','2026-01-01','2026-01-02'),/日期无效/);
});
