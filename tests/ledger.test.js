import test from 'node:test';
import assert from 'node:assert/strict';
import {validateTrade,validateDividend,cashForTrade,cashForDividend,cashTransfer,positionEquity} from '../src/ledger.js';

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

test('US margin is deducted from market value and own cost basis',()=>{
  assert.deepEqual(positionEquity('18760','17574.2','5000'),{
    netValue:'13760',
    ownCapital:'12574.2',
    profit:'1185.8',
    returnPct:'9.43'
  });
});
test('margin above own cost produces no misleading return percentage',()=>{
  assert.deepEqual(positionEquity('8000','10000','12000'),{
    netValue:'-4000',
    ownCapital:'-2000',
    profit:'-2000',
    returnPct:null
  });
});
test('unleveraged positions keep normal value and return calculations',()=>{
  assert.deepEqual(positionEquity('120','100','0'),{
    netValue:'120',
    ownCapital:'100',
    profit:'20',
    returnPct:'20.00'
  });
});
test('negative financing amount is rejected',()=>{
  assert.throws(()=>positionEquity('100','100','-1'),/不能为负/);
});
