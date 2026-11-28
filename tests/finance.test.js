import test from 'node:test';import assert from 'node:assert/strict';import {value,total,pnl,money} from '../src/finance.js';
test('decimal precision',()=>assert.equal(money(total([value('0.1','1'),value('0.2','1')])),'0.30'));
test('currency',()=>assert.equal(money(value('100','12.34','7.1234')),'8790.28'));
test('external flow excluded',()=>assert.equal(money(pnl('110100','10000',['100000'])),'100.00'));
