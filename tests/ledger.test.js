import test from 'node:test';
import assert from 'node:assert/strict';
import {validateTrade,validateDividend} from '../src/ledger.js';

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
\ntest('opening position includes buy fee in average cost',()=>{\n  const x=validateTrade({side:'BUY',quantity:'10',price:'12',fee:'2'},'0','0');\n  assert.equal(x.nextCost,'12.2');\n});\n