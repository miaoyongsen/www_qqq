import test from 'node:test';
import assert from 'node:assert/strict';
import {buildRefreshWork,selectRefreshBatch,buildDashboard,chartGeometry} from '../src/dashboard.js';

test('dashboard watches refresh even without assets and never become portfolio positions',()=>{
  const work=buildRefreshWork([]);
  assert.equal(work.length,4);
  assert.ok(work.every(x=>!x.required));
  const holding={market:'US',symbol:'QQQM',currency:'USD'};
  const combined=buildRefreshWork([holding,{market:'CASH',symbol:'',currency:'USD'}]);
  assert.equal(combined.filter(x=>x.market==='US'&&x.symbol==='QQQM').length,1);
  assert.equal(combined.find(x=>x.market==='FX'&&x.symbol==='USD').required,true);
  assert.equal(combined.find(x=>x.market==='US').required,true);
  const stocks=Array.from({length:5},(_,i)=>({market:'CN',symbol:'SH60000'+i,currency:'CNY'}));
  const full=buildRefreshWork(stocks),a=selectRefreshBatch(full,0,false,true),b=selectRefreshBatch(full,a.next,false,true);
  assert.equal(a.batch.length,6);
  assert.equal(a.batch[0].symbol,'USD');
  assert.notDeepEqual(a.batch.slice(4),b.batch.slice(4));
});
test('historical chart uses actual quote date, never duplicates old quotes onto later snapshot days',()=>{
  const usd={market:'FX',symbol:'USD',currency:'CNY',price:'6.7123',quoted_at:'2026-12-19T12:00:00Z',quality:'daily_reference'};
  const btc={market:'CRYPTO',symbol:'BTC',currency:'USD',price:'90000',quoted_at:'2026-12-20T17:00:00Z',quality:'continuous'};
  const snapshots=[{day:'2026-12-20',total:'1000.0000',daily_pnl:null,details:JSON.stringify([{fx:usd}])},{day:'2026-12-21',total:'1200.0000',daily_pnl:'200.0000',details:JSON.stringify([{fx:usd,quote:btc}])}];
  const result=buildDashboard(snapshots,[usd,btc],[],'2026-12-21','2026-12-21T10:00:00Z');
  const fx=result.markets.find(x=>x.market==='FX');
  assert.equal(fx.quote.day,'2026-12-19');
  assert.deepEqual(fx.history,[{day:'2026-12-19',price:'6.7123'}]);
  assert.equal(result.markets.find(x=>x.market==='CRYPTO').quote.day,'2026-12-21');
  assert.equal(result.markets.find(x=>x.market==='GOLD').quote,null);
  assert.equal(result.snapshots[0].daily_pnl,null);
  assert.ok(!('details' in result.snapshots[0]));
});
test('geometry retains legitimate zero returns but not missing values or dates',()=>{
  const p=[{day:'2026-12-17',daily_pnl:'0'},{day:'2026-12-19',daily_pnl:null},{day:'2026-12-20',daily_pnl:'-10'},{day:'2026-12-21',daily_pnl:'5'}];
  const c=chartGeometry(p,'daily_pnl','2026-12-15','2026-12-21',{zero:true});
  assert.deepEqual(c.points.map(x=>x.value),[0,-10,5]);
  assert.ok(c.points[1].x-c.points[0].x>c.points[2].x-c.points[1].x);
  assert.ok(c.zeroY>0&&c.zeroY<190);
  assert.ok(c.points.every(p=>Number.isFinite(p.y)));
});
