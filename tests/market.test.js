import test from 'node:test';
import assert from 'node:assert/strict';
import {validateSourceConfig,symbols,parseSinaUS} from '../src/market.js';

const base={id:'sina_cn',name:'新浪财经',market:'CN',adapter:'sina',url_template:'https://hq.sinajs.cn/list={sina_symbol}',enabled:1,priority:40};

test('accepts configured HTTPS market source with symbol template',()=>{
  const x=validateSourceConfig(base);
  assert.equal(x.id,'sina_cn');
  assert.equal(x.enabled,1);
  assert.equal(x.priority,40);
});

test('rejects non-HTTPS endpoints',()=>{
  assert.throws(()=>validateSourceConfig({...base,url_template:'http://example.com/{symbol}'}),/HTTPS/);
});

test('rejects localhost and private network endpoints',()=>{
  assert.throws(()=>validateSourceConfig({...base,url_template:'https://127.0.0.1/quote?symbol={symbol}'}),/公网 HTTPS/);
  assert.throws(()=>validateSourceConfig({...base,url_template:'https://192.168.1.10/quote?symbol={symbol}'}),/公网 HTTPS/);
});

test('rejects unsupported adapter-market combinations',()=>{
  assert.throws(()=>validateSourceConfig({...base,market:'HK'}),/新浪适配器/);
});

test('rejects invalid priority and overlong URL',()=>{
  assert.throws(()=>validateSourceConfig({...base,priority:1000}),/优先级/);
  assert.throws(()=>validateSourceConfig({...base,url_template:'https://example.com/'+'x'.repeat(700)}),/接口地址/);
});

test('rejects IPv6 loopback and unknown placeholders',()=>{
  assert.throws(()=>validateSourceConfig({...base,url_template:'https://[::1]/quote?symbol={symbol}'}),/公网 HTTPS/);
  assert.throws(()=>validateSourceConfig({...base,url_template:'https://example.com/quote?symbol={unknown}'}),/不支持的变量/);
});

test('Alpaca API keys cannot be sent to a custom host',()=>{
  assert.throws(()=>validateSourceConfig({id:'alpaca_us',name:'Alpaca',market:'US',adapter:'alpaca',url_template:'https://attacker.example/{symbol}',enabled:1,priority:10}),/API 密钥泄露/);
});

test('normalizes exchange-listed crypto and commodity symbols for Yahoo',()=>{
  assert.equal(symbols({market:'US',symbol:'BTC-USD',currency:'USD'}).yahoo_symbol,'BTC-USD');
  assert.equal(symbols({market:'US',symbol:'GC=F',currency:'USD'}).yahoo_symbol,'GC=F');
});

test('normalizes Hong Kong symbols without losing leading zeros',()=>{
  assert.equal(symbols({market:'HK',symbol:'00005',currency:'HKD'}).yahoo_symbol,'0005.HK');
});

test('US ticker suffix is optional for QQQM',()=>{
  assert.equal(symbols({market:'US',symbol:'qqqm.us',currency:'USD'}).yahoo_symbol,'QQQM');
  assert.equal(symbols({market:'US',symbol:'qqqm',currency:'USD'}).symbol,'QQQM');
});

test('Sina US selects newer extended quote with Eastern timezone',()=>{
 const f=Array(36).fill('');f[1]='100';f[3]='2025-01-07 05:00:00';f[21]='101';f[24]='2025-01-06 17:00:00';f[26]='99';
 const q=parseSinaUS({market:'US',symbol:'QQQM',currency:'USD'},f,'Sina');
 assert.equal(q.price,'101');assert.equal(q.quoted_at,'2025-01-06T22:00:00.000Z');assert.equal(q.quality,'after_hours');
});
test('Sina US ignores extended prices without a complete timestamp',()=>{
 const f=Array(36).fill('');f[1]='100';f[3]='2025-01-07 05:00:00';f[21]='101';f[24]='17:00';f[26]='99';
 assert.equal(parseSinaUS({market:'US',symbol:'QQQM',currency:'USD'},f,'Sina').price,'100');
});
