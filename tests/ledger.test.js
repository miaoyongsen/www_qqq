import test from 'node:test';
import assert from 'node:assert/strict';
import {validateTrade,validateDividend,cashForTrade,cashForDividend,cashTransfer,marginBuySettlement,marginSellSettlement} from '../src/ledger.js';

test('buy updates weighted average cost including fee',()=>{
  const x=validateTrade({side:'BUY',quantity:'10',price:'12',fee:'2'},'10','10');
  assert.equal(x.nextQuantity,'20');
  assert.equal(x.nextCost,'11.1');
  assert.equal(x.realized,'0');
});
test('sell preserves average cost and calculates realized pnl',()=>{
  const x=validateTrade({side:'SELL',quantity:'5',price:'15',fee:'1'},'10','10');
  assert.equal(x.nextQuantity,'5');
  assert.equal(x.nextCost,'10');
  assert.equal(x.realized,'24');
});
test('cannot sell more than holding',()=>{
  assert.throws(()=>validateTrade({side:'SELL',quantity:'11',price:'15'},'10','10'),/超过当前持仓/);
});
test('dividend net after tax',()=>{
  assert.deepEqual(validateDividend({gross_amount:'100',tax_amount:'10'}),{gross:'100',tax:'10',net:'90'});
});
test('dividend tax cannot exceed gross',()=>{
  assert.throws(()=>validateDividend({gross_amount:'100',tax_amount:'101'}));
});

test('opening position includes buy fee in average cost',()=>{
  const x=validateTrade({side:'BUY',quantity:'10',price:'12',fee:'2'},'0','0');
  assert.equal(x.nextCost,'12.2');
});

test('buy debits cash including fees',()=>{
  assert.deepEqual(cashForTrade('10','12','2','BUY','500'),{change:'-122',balance:'378'});
});
test('sell credits cash after fees',()=>{
  assert.deepEqual(cashForTrade('5','15','1','SELL','100'),{change:'74',balance:'174'});
});
test('buy cannot overdraw cash',()=>{
  assert.throws(()=>cashForTrade('10','12','2','BUY','100'),/现金余额不足/);
});
test('dividend credits net cash',()=>{
  assert.deepEqual(cashForDividend('90','10'),{change:'90',balance:'100'});
});
test('cash transfer is balance neutral before fee',()=>{
  assert.deepEqual(cashTransfer('50','2','100','5'),{from:'48',to:'55'});
});
test('cash transfer rejects insufficient balance',()=>{
  assert.throws(()=>cashTransfer('99','2','100','0'),/余额不足/);
});

test('margin buy uses cash first and borrows only the shortfall',()=>{
  assert.deepEqual(marginBuySettlement('10','100','5','400','100'),{cashChange:'-400',cashBalance:'0',loanChange:'605',loanBalance:'705'});
});
test('margin buy does not borrow when cash is sufficient',()=>{
  assert.deepEqual(marginBuySettlement('2','100','1','500','100'),{cashChange:'-201',cashBalance:'299',loanChange:'0',loanBalance:'100'});
});
test('margin sell repays principal first and keeps excess proceeds as cash',()=>{
  assert.deepEqual(marginSellSettlement('10','100','5','0','600'),{cashChange:'395',cashBalance:'395',loanChange:'-600',loanBalance:'0'});
  assert.deepEqual(marginSellSettlement('10','100','5','0','6000'),{cashChange:'395',cashBalance:'395',loanChange:'-600',loanBalance:'5400'});
});
test('margin sell can create a small loan only if fees exceed proceeds',()=>{
  assert.deepEqual(marginSellSettlement('1','1','2','10','0'),{cashChange:'0',cashBalance:'10',loanChange:'1',loanBalance:'1'});
});
test('margin helpers reject negative balances and invalid quantities',()=>{
  assert.throws(()=>marginBuySettlement('1','10','0','-1','0'));
  assert.throws(()=>marginSellSettlement('0','10','0','10','0'));
});
