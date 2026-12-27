import test from 'node:test';
import assert from 'node:assert/strict';
import {cents,bounds,validDay,applyMessage,summary} from '../src/family.js';
import {encryptXML,decryptXML,sign,wechatCallback} from '../src/wechat.js';
const secret=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).slice(0,-1);
test('精确金额、日期与自然周期',()=>{
 assert.equal(cents('0.29'),29);assert.equal(cents('123.01'),12301);assert.throws(()=>cents('0.001'));assert.throws(()=>cents('-1'));assert.equal(validDay('2026-02-30'),false);assert.deepEqual(bounds('week','2026-12-27'),['2026-12-21','2026-12-27']);assert.deepEqual(bounds('month','2024-02-05'),['2024-02-01','2024-02-29']);
});
test('微信 AES 32字节补位全长度，拒绝错误AppID',async()=>{
 for(let i=0;i<64;i++){const s='中文'+ 'x'.repeat(i),c=await encryptXML(s,'wx-test',secret);assert.equal(await decryptXML(c,'wx-test',secret),s);await assert.rejects(()=>decryptXML(c,'wx-wrong',secret))}
});
test('GET 验证正确签名与错误签名',async()=>{
 const token='abcdefghijklmnopqrstuvwxyz123456',timestamp=String(Math.floor(Date.now()/1000)),nonce='12',signature=await sign(token,timestamp,nonce),env={WECHAT_TOKEN:token,WECHAT_APP_ID:'wx-test',WECHAT_AES_KEY:secret};
 let u='https://example.test/api/wechat/callback?timestamp='+timestamp+'&nonce='+nonce+'&echostr=hello&signature=';
 assert.equal(await(await wechatCallback(new Request(u+signature),env)).text(),'hello');
 assert.equal((await wechatCallback(new Request(u+'wrong'),env)).status,403);
});
test('未知微信用户不能访问数据库',async()=>{
 const token='abcdefghijklmnopqrstuvwxyz123456',timestamp=String(Math.floor(Date.now()/1000)),nonce='12',env={WECHAT_TOKEN:token,WECHAT_APP_ID:'wx-test',WECHAT_AES_KEY:secret,WECHAT_MEMBERS:'{}'};
 const c=await encryptXML('<xml><ToUserName><![CDATA[gh-test]]></ToUserName><FromUserName><![CDATA[unknown]]></FromUserName><MsgType><![CDATA[text]]></MsgType><Content><![CDATA[本月预算]]></Content><MsgId>123</MsgId></xml>',env.WECHAT_APP_ID,secret);
 const signature=await sign(token,timestamp,nonce,c);
 const r=await wechatCallback(new Request('https://example.test/api/wechat/callback?timestamp='+timestamp+'&nonce='+nonce+'&msg_signature='+signature,{method:'POST',body:'<xml><Encrypt><![CDATA['+c+']]></Encrypt></xml>'}),env);
 assert.equal(r.status,200);const out=await r.text(),reply=await decryptXML(out.match(/<Encrypt><!\[CDATA\[(.*?)\]\]><\/Encrypt>/)[1],env.WECHAT_APP_ID,secret);assert.match(reply,/未绑定家庭账本/);
});
test('SQLite 预算、记账、事务去重及撤销',async(t)=>{
 let SQLite;try{SQLite=await import('node:sqlite')}catch{t.skip('Node 20 无内置 SQLite；此用例需要 Node 22+');return}
 const {readFileSync}=await import('node:fs');
 const native=new SQLite.DatabaseSync(':memory:');native.exec(readFileSync(new URL('../migrations/0099_family_ledger.sql',import.meta.url),'utf8'));
 const db={prepare(sql){return{bind(...args){const q=native.prepare(sql);return{first:async()=>q.get(...args),all:async()=>({results:q.all(...args)}),run:async()=>q.run(...args)}}}},async batch(stmts){native.exec('BEGIN');try{for(const s of stmts)await s.run();native.exec('COMMIT')}catch(e){native.exec('ROLLBACK');throw e}}};
 const {familyAPI,today}=await import('../src/family.js');
 const call=(p,method='GET',data)=>familyAPI(new Request('https://example.test/api/family'+p,{method,...(data?{body:JSON.stringify(data)}:{})}),{DB:db});
 await call('/budgets','POST',{period:'month',category:'全部',amount:'100.00'});
 await call('/entries','POST',{kind:'expense',day:today(),category:'餐饮',amount:'10.23',note:'test'});
 const s=await summary(db,'month');assert.equal(s.budget[0].remaining,8977);
 const a=await applyMessage(db,'123','本月预算','甲',{}),b=await applyMessage(db,'123','本年报表','甲',{});assert.equal(a,b);
 assert.equal(native.prepare('select count(*) n from family_wechat_receipts').get().n,1);
 const originalFetch=globalThis.fetch;try{
  globalThis.fetch=async()=>Response.json({choices:[{message:{content:JSON.stringify({action:'record',entries:[{day:today(),kind:'expense',category:'餐饮',amount:'3.21',note:'茶'}]})}}]});
  const model={FAMILY_AI_URL:'https://example.test/api',FAMILY_AI_KEY:'test',FAMILY_AI_MODEL:'test'};
  assert.match(await applyMessage(db,'124','今天喝茶花3.21元','甲',model),/已记录/);
  await applyMessage(db,'124','今天喝茶花3.21元','甲',model);
  assert.equal(native.prepare('select count(*) n from family_entries').get().n,2);
 }finally{globalThis.fetch=originalFetch}
 await call('/entries/'+s.list[0].id,'DELETE');assert.equal((await summary(db,'month')).budget[0].remaining,9679);
 assert.match(await (await call('/report')).text(),/日期/);
 native.close();
});

test('DeepSeek 官方接口关闭思考模式并使用 JSON',async()=>{
 const {interpret}=await import('../src/family.js');const original=globalThis.fetch;
 try{globalThis.fetch=async(url,options)=>{assert.equal(url.hostname,'api.deepseek.com');const body=JSON.parse(options.body);assert.equal(body.model,'deepseek-flash');assert.deepEqual(body.thinking,{type:'disabled'});assert.equal(body.response_format.type,'json_object');return Response.json({choices:[{message:{content:'{"action":"help"}'}}]})};assert.deepEqual(await interpret('你好',{FAMILY_AI_URL:'https://api.deepseek.com/chat/completions',FAMILY_AI_KEY:'test',FAMILY_AI_MODEL:'deepseek-flash'}),{action:'help'})}finally{globalThis.fetch=original}
});
