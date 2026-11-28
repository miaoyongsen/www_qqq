import {decimal,value,total,money,pnl} from './finance.js';
import {validateTrade,validateDividend} from './ledger.js';
import {probe,refresh} from './market.js';
const json=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store'}});
const day=()=>new Date(Date.now()+28800000).toISOString().slice(0,10);
const rows=async(db,sql,...args)=>(await db.prepare(sql).bind(...args).all()).results;
const markets={CN:'CNY',HK:'HKD',US:'USD'};
const currencies=['CNY','USD','HKD','JPY','EUR','GBP','SGD'];
function asset(x){const market=String(x.market),currency=String(x.currency),symbol=String(x.symbol||'').trim().toUpperCase();if(!['CN','HK','US','MANUAL','CASH'].includes(market)||!currencies.includes(currency)||markets[market]&&markets[market]!==currency)throw Error('市场或币种错误');if(market==='CN'&&!/^(SH|SZ|BJ)\d{6}$/.test(symbol)||market==='HK'&&!/^\d{5}$/.test(symbol)||market==='US'&&!/^[A-Z0-9.-]{1,15}$/.test(symbol))throw Error('证券代码错误');const quantity=decimal(x.quantity),cost=decimal(x.cost||'0');if(quantity.lt(0)||cost.lt(0))throw Error('数量或成本不能为负');const manual_price=market==='CASH'?'1':market==='MANUAL'?decimal(x.manual_price).toFixed():null;if(manual_price!==null&&decimal(manual_price).lt(0))throw Error('价格不能为负');const name=String(x.name||'').trim(),account=String(x.account||'默认账户').trim();if(!name||name.length>100||account.length>100)throw Error('名称或账户错误');return {name,market,symbol,currency,quantity:quantity.toFixed(),cost:cost.toFixed(),account,manual_price}}
async function inventory(env){const a=await rows(env.DB,'SELECT * FROM assets ORDER BY account,name'),q=await rows(env.DB,'SELECT * FROM quotes');const map=new Map(q.map(x=>[x.market+':'+x.symbol,x]));const details=a.map(x=>{const quote=map.get(x.market+':'+x.symbol),fx=x.currency==='CNY'?null:map.get('FX:'+x.currency),price=x.manual_price??quote?.price,rate=x.currency==='CNY'?'1':fx?.price;const amount=price!=null&&rate?value(x.quantity,price,rate):null;return {...x,price:price??null,rate:rate??null,quote:quote??null,fx:fx??null,amount:amount?.toFixed()??null,holding_pnl:amount&&rate?value(x.quantity,decimal(price).minus(decimal(x.cost)).toFixed(),rate).toFixed():null}});const complete=details.every(x=>x.amount!==null);return {details,complete,total:complete?money(total(details.map(x=>decimal(x.amount)))):null}}
async function update(env){const a=await rows(env.DB,'SELECT DISTINCT market,symbol,currency FROM assets');const work=a.filter(x=>markets[x.market]);for(const c of new Set(a.map(x=>x.currency).filter(x=>x!=='CNY')))work.push({market:'FX',symbol:c,currency:'CNY'}); // bound free-tier subrequests per invocation
const cursor=await env.DB.prepare("SELECT value FROM settings WHERE key='refresh_cursor'").first();const start=Number(cursor?.value||0)%Math.max(work.length,1);const batch=[...work.slice(start),...work.slice(0,start)].slice(0,6);const results=[];for(const item of batch){try{results.push({...item,ok:await refresh(item,env)})}catch(e){results.push({...item,ok:false,error:String(e.message)})}}await env.DB.prepare("INSERT INTO settings VALUES('refresh_cursor',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(String((start+batch.length)%Math.max(work.length,1))).run();return results}
async function snapshot(env){const v=await inventory(env);if(!v.complete)return {ok:false,error:'行情或汇率缺失，未生成快照'};if(v.details.some(x=>x.quote&&Date.now()-Date.parse(x.quote.quoted_at)>96*3600000||x.fx&&Date.now()-Date.parse(x.fx.quoted_at)>96*3600000))return {ok:false,error:'行情过期，未生成快照'};const d=day();if(await env.DB.prepare('SELECT day FROM deleted_snapshots WHERE day=?').bind(d).first())return {ok:false,error:'该日期已删除'};await env.DB.prepare('INSERT INTO snapshots VALUES(?,?,?,?) ON CONFLICT(day) DO NOTHING').bind(d,v.total,JSON.stringify(v.details),new Date().toISOString()).run();return {ok:true,day:d,total:v.total}}
async function overview(env){const v=await inventory(env),d=day(),prev=await env.DB.prepare('SELECT day,total FROM snapshots WHERE day<? ORDER BY day DESC LIMIT 1').bind(d).first(),year=d.slice(0,4)+'-01-01',annual=await env.DB.prepare('SELECT total FROM snapshots WHERE day=?').bind(year).first(),setting=await env.DB.prepare("SELECT value FROM settings WHERE key='year_start'").first();const daily=prev&&prev.day===new Date(Date.now()+28800000-86400000).toISOString().slice(0,10)&&v.complete?money(pnl(v.total,prev.total,(await rows(env.DB,'SELECT amount FROM flows WHERE day>? AND day<=?',prev.day,d)).map(x=>x.amount))):null;const base=annual?.total??setting?.value;const yearly=base!=null&&v.complete?money(pnl(v.total,base,(await rows(env.DB,'SELECT amount FROM flows WHERE day>=? AND day<=?',year,d)).map(x=>x.amount))):null;return {...v,daily,yearly,previous_day:prev?.day??null}}
async function authenticated(req,env){if(!env.ADMIN_TOKEN||env.ADMIN_TOKEN.length<32)return false;const v=req.headers.get('Authorization')||'';const enc=new TextEncoder();const hash=async x=>new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(x)));const a=await hash(v),b=await hash('Bearer '+env.ADMIN_TOKEN);let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0}
export default {async fetch(req,env){const u=new URL(req.url),p=u.pathname,m=req.method;if(!p.startsWith('/api/'))return env.ASSETS.fetch(req);if(!await authenticated(req,env))return json({error:'未认证'},401);try{
if(p==='/api/overview'&&m==='GET')return json(await overview(env));
if(p==='/api/assets'&&m==='GET')return json(await rows(env.DB,'SELECT * FROM assets'));
if(p==='/api/assets'&&m==='POST'){const x=asset(await req.json()),id=crypto.randomUUID();await env.DB.prepare('INSERT INTO assets VALUES(?,?,?,?,?,?,?,?,?)').bind(id,x.name,x.market,x.symbol,x.currency,x.quantity,x.cost,x.account,x.manual_price).run();return json({id},201)}
if(p.startsWith('/api/assets/')&&(m==='PUT'||m==='DELETE')){const id=p.split('/').pop();if(m==='DELETE'){const used=await env.DB.prepare('SELECT (SELECT COUNT(*) FROM trades WHERE asset_id=?)+(SELECT COUNT(*) FROM dividends WHERE asset_id=?) AS n').bind(id,id).first();if(Number(used?.n||0)>0)throw Error('该资产已有交易或分红历史，不能删除；请保留资产档案');await env.DB.prepare('DELETE FROM assets WHERE id=?').bind(id).run()}else{const x=asset(await req.json());await env.DB.prepare('UPDATE assets SET name=?,market=?,symbol=?,currency=?,quantity=?,cost=?,account=?,manual_price=? WHERE id=?').bind(x.name,x.market,x.symbol,x.currency,x.quantity,x.cost,x.account,x.manual_price,id).run()}return json({ok:true})}
if(p==='/api/refresh'&&m==='POST')return json(await update(env));
if(p==='/api/probe'&&m==='POST'){const x=await req.json();const a=asset({...x,name:'probe',quantity:'1',cost:'0'});return json(await probe(a,env))}
if(p==='/api/quotes'&&m==='GET')return json(await rows(env.DB,'SELECT * FROM quotes ORDER BY market,symbol'));
if(p==='/api/logs'&&m==='GET')return json(await rows(env.DB,'SELECT * FROM market_logs ORDER BY id DESC LIMIT 100'));
if(p==='/api/snapshots'&&m==='GET')return json(await rows(env.DB,'SELECT day,total,created_at FROM snapshots ORDER BY day DESC LIMIT 366'));
if(p==='/api/snapshots'&&m==='POST'){await update(env);return json(await snapshot(env))}
if(p.startsWith('/api/snapshots/')&&m==='DELETE'){const d=p.split('/').pop();if(!/^\d{4}-\d{2}-\d{2}$/.test(d))throw Error('无效日期');await env.DB.batch([env.DB.prepare('INSERT OR IGNORE INTO deleted_snapshots VALUES(?)').bind(d),env.DB.prepare('DELETE FROM snapshots WHERE day=?').bind(d)]);return json({ok:true})}
if(p==='/api/trades'&&m==='GET')return json(await rows(env.DB,'SELECT t.*,a.name asset_name,a.symbol,a.currency FROM trades t JOIN assets a ON a.id=t.asset_id ORDER BY t.day DESC,t.created_at DESC LIMIT 2000'));
if(p==='/api/trades'&&m==='POST'){
 const x=await req.json(),a=await env.DB.prepare('SELECT * FROM assets WHERE id=?').bind(String(x.asset_id||'')).first();
 if(!a)throw Error('找不到对应资产');
 if(!['CN','HK','US'].includes(a.market))throw Error('现金或手动估值资产暂不支持证券交易录入');
 const t=validateTrade(x,a.quantity,a.cost),id=crypto.randomUUID(),created=new Date().toISOString(),dayValue=String(x.day||'');
 if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(dayValue)||Number.isNaN(Date.parse(dayValue+'T00:00:00Z')))throw Error('交易日期无效');
 const note=String(x.note||'').slice(0,200);
 const batch=await env.DB.batch([
  env.DB.prepare('UPDATE assets SET quantity=?,cost=? WHERE id=? AND quantity=? AND cost=?').bind(t.nextQuantity,t.nextCost,a.id,a.quantity,a.cost),
  env.DB.prepare("INSERT INTO trades(id,asset_id,day,side,quantity,price,fee,realized_pnl,note,created_at) SELECT ?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM assets WHERE id=? AND quantity=? AND cost=?)").bind(id,a.id,dayValue,t.side,t.quantity,t.price,t.fee,t.realized,note,created,a.id,t.nextQuantity,t.nextCost)
 ]);
 if(!batch[1]?.meta?.changes)throw Error('持仓已被其他操作修改，请刷新后重试');
 return json({id,quantity:t.nextQuantity,average_cost:t.nextCost,realized_pnl:t.realized},201);
}
if(p==='/api/dividends'&&m==='GET')return json(await rows(env.DB,'SELECT d.*,a.name asset_name,a.symbol FROM dividends d JOIN assets a ON a.id=d.asset_id ORDER BY d.day DESC,d.created_at DESC LIMIT 2000'));
if(p==='/api/dividends'&&m==='POST'){
 const x=await req.json(),a=await env.DB.prepare('SELECT * FROM assets WHERE id=?').bind(String(x.asset_id||'')).first();
 if(!a)throw Error('找不到对应资产');
 const d=validateDividend(x),dayValue=String(x.day||'');
 if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(dayValue)||Number.isNaN(Date.parse(dayValue+'T00:00:00Z')))throw Error('分红到账日期无效');
 const id=crypto.randomUUID();
 await env.DB.prepare('INSERT INTO dividends(id,asset_id,day,currency,gross_amount,tax_amount,net_amount,note,created_at) VALUES(?,?,?,?,?,?,?,?,?)').bind(id,a.id,dayValue,a.currency,d.gross,d.tax,d.net,String(x.note||'').slice(0,200),new Date().toISOString()).run();
 return json({id,...d},201);
}
if(p==='/api/flows'&&m==='GET')return json(await rows(env.DB,'SELECT * FROM flows ORDER BY day DESC'));
if(p==='/api/flows'&&m==='POST'){const x=await req.json();if(!/^\d{4}-\d{2}-\d{2}$/.test(x.day))throw Error('无效日期');await env.DB.prepare('INSERT INTO flows VALUES(?,?,?,?)').bind(crypto.randomUUID(),x.day,decimal(x.amount).toFixed(),String(x.note||'').slice(0,200)).run();return json({ok:true})}
if(p==='/api/settings'&&m==='POST'){const x=await req.json();await env.DB.prepare("INSERT INTO settings VALUES('year_start',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(decimal(x.year_start).toFixed()).run();return json({ok:true})}
if(p==='/api/export'&&m==='GET'){const out={};for(const t of ['assets','quotes','snapshots','flows','trades','dividends','settings','deleted_snapshots'])out[t]=await rows(env.DB,'SELECT * FROM '+t);return json(out)}
return json({error:'不存在'},404)}catch(e){return json({error:String(e.message).slice(0,250)},400)}},async scheduled(event,env,ctx){ctx.waitUntil((async()=>{await update(env);if(event.cron==='50 15 * * *')await snapshot(env);await env.DB.prepare('DELETE FROM market_logs WHERE id NOT IN (SELECT id FROM market_logs ORDER BY id DESC LIMIT 2000)').run()})())}};
