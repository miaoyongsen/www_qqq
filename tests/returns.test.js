import test from 'node:test';
import assert from 'node:assert/strict';
import {modifiedDietz,xirr} from '../src/returns.js';

test('Modified Dietz excludes an external deposit from investment profit',()=>{
  const result=modifiedDietz('10000','20100',[{day:'2026-06-01',amount:'10000'}],'2026-01-01','2026-12-31');
  assert.ok(Math.abs(Number(result)-0.6304)<0.01);
});

test('Modified Dietz returns null when weighted capital is not positive',()=>{
  assert.equal(modifiedDietz('0','0',[],'2026-01-01','2026-12-31'),null);
});

test('XIRR computes a positive annualized return for a profitable investment',()=>{
  const result=Number(xirr('1000','1100',[],'2025-01-01','2026-01-01'));
  assert.ok(result>9.9&&result<10.1);
});

test('XIRR includes the timing of an external contribution',()=>{
  const result=Number(xirr('1000','2200',[{day:'2025-07-01',amount:'1000'}],'2025-01-01','2026-01-01'));
  assert.ok(result>13&&result<14);
});
