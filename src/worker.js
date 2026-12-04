import {decimal,value,total,money,pnl} from './finance.js';
import {validateTrade,validateDividend,cashForTrade,cashForDividend,cashTransfer,marginBuySettlement,marginSellSettlement} from './ledger.js';
import {probe,refresh,sourceConfigs,validateSourceConfig,testSource} from './market.js';
import {modifiedDietz,xirr} from './returns.js';
import {marketClock,quoteSession} from './market-calendar.js';
const json=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store'}});
const day=()=>new Date(Date.now()+28800000).toISOString().slice(0,10);
const rows=async(db,sql,...args)=>(await db.prepare(sql).bind(...args).all()).results;
const manualAssetAmount=a=>{
 const unit=a.market==='CASH'?'1':a.market==='MANUAL'?(a.manual_price||'0'):(a.cost||'0');
 const gross=decimal(a.quantity||'0').times(decimal(unit));
 const net=a.market==='US'?gross.minus(decimal(a.financed_amount||'0')):gross;
 return (a.asset_type==='负债'?net.negated():net).toFixed();
};
const fundChangeStatement=(env,x)=>env.DB.prepare('INSERT INTO fund_changes(id,day,created_at,action,category,entity_id,entity_name,account,currency,amount_before,amount_after,amount_delta,quantity_before,quantity_after,description,reference_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(
 x.id||crypto.randomUUID(),x.day||day(),x.created_at||new Date().toISOString(),x.action,x.category,x.entity_id||null,
 String(x.entity_name||''),String(x.account||''),String(x.currency||'CNY'),x.amount_before??null,x.amount_after??null,
 String(x.amount_delta??'0'),x.quantity_before??null,x.quantity_after??null,String(x.description||'').slice(0,500),x.reference_id||null
);
const fundChangeAfterVersionStatement=(env,x,assetId,version)=>env.DB.prepare('INSERT INTO fund_changes(id,day,created_at,action,category,entity_id,entity_name,account,currency,amount_before,amount_after,amount_delta,quantity_before,quantity_after,description,reference_id) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM assets WHERE id=? AND version=?)').bind(
 x.id||crypto.randomUUID(),x.day||day(),x.created_at||new Date().toISOString(),x.action,x.category,x.entity_id||null,
 String(x.entity_name||''),String(x.account||''),String(x.currency||'CNY'),x.amount_before??null,x.amount_after??null,
 String(x.amount_delta??'0'),x.quantity_before??null,x.quantity_after??null,String(x.description||'').slice(0,500),x.reference_id||null,assetId,version
);


const markets={CN:'CNY',HK:'HKD',US:'USD',CRYPTO:'USD',GOLD:'CNY',FUND:'CNY'};
const currencies=['CNY','USD','HKD','JPY','EUR','GBP','SGD'];
function asset(x){
 const market=String(x.market),currency=String(x.currency);
 const symbol=String(market==='GOLD'?'AU9999':x.symbol||'').trim().toUpperCase()
  .replace(market==='CRYPTO'?/-USD$/:/$^/,'').replace(market==='CRYPTO'?/^XBT$/:/$^/,'BTC');
 const asset_type=market==='FUND'?'场外基金':market==='GOLD'?'实物黄金':market==='CRYPTO'?'数字货币':market==='CASH'?'现金':String(x.asset_type||'证券');
 if(!['CN','HK','US','CRYPTO','GOLD','FUND','MANUAL','CASH'].includes(market)||!currencies.includes(currency)||markets[market]&&markets[market]!==currency)throw Error('市场或币种错误');
 if(!['证券','场内ETF','场外基金','实物黄金','数字货币','国债逆回购','银行存款','现金','理财','其他资产','负债'].includes(asset_type))throw Error('资产类别无效');
 if(market==='CN'&&!/^(SH|SZ|BJ)\d{6}$/.test(symbol)||market==='HK'&&!/^\d{5}$/.test(symbol)||market==='US'&&!/^[A-Z0-9.=^-]{1,20}$/.test(symbol))throw Error('证券代码错误');
 if(market==='CRYPTO'&&!/^[A-Z0-9]{2,12}$/.test(symbol))throw Error('数字货币代码错误');
 if(market==='FUND'&&!/^\d{6}$/.test(symbol))throw Error('基金代码必须为六位数字');
 const quantity=decimal(x.quantity),cost=decimal(x.cost||'0'),financed=decimal(String(x.financed_amount??'0'));
 if(quantity.lt(0)||cost.lt(0))throw Error('数量或成本不能为负');
 if(financed.lt(0))throw Error('融资金额不能为负数');
 if(!financed.isZero()&&(market!=='US'||currency!=='USD'||!['证券','场内ETF'].includes(asset_type)))throw Error('融资金额仅适用于美元计价的美股证券/场内ETF');
 const manual_price=market==='CASH'?'1':market==='MANUAL'?decimal(x.manual_price).toFixed():null;
 if(manual_price!==null&&decimal(manual_price).lt(0))throw Error('价格不能为负');
 const name=String(x.name||'').trim(),account=String(x.account||'默认账户').trim(),sector=String(x.sector||'未分类').trim();
 if(!name||name.length>100||account.length>100||!sector||sector.length>60)throw Error('名称、账户或行业分类错误');
 return {name,market,symbol,currency,quantity:quantity.toFixed(),cost:cost.toFixed(),account,manual_price,sector,asset_type,financed_amount:market==='US'?financed.toFixed():'0'};
}
async function inventory(env){const a=await rows(env.DB,'SELECT * FROM assets ORDER BY account,name'),q=await rows(env.DB,'SELECT * FROM quotes'),holidays=await rows(env.DB,'SELECT market,day,name,kind,close_minute,source_url FROM market_holidays');const map=new Map(q.map(x=>[x.market+':'+x.symbol,x]));const details=a.map(x=>{const quote=map.get(x.market+':'+x.symbol),fx=x.currency==='CNY'?null:map.get('FX:'+x.currency),manual=x.manual_price!==null&&x.manual_price!==undefined,price=manual?x.manual_price:quote?.price,rate=x.currency==='CNY'?'1':fx?.price,now=Date.now(),quote_age_minutes=quote?Math.max(0,Math.floor((now-Date.parse(quote.quoted_at))/60000)):null,fx_age_minutes=fx?Math.max(0,Math.floor((now-Date.parse(fx.quoted_at))/60000)):null,quote_stale=!manual&&!!quote&&now-Date.parse(quote.quoted_at)>(x.market==='CRYPTO'?3600000:x.market==='FUND'?14*86400000:96*3600000),fx_stale=!!fx&&now-Date.parse(fx.quoted_at)>7*86400000,price_valid=manual||!!quote&&!quote_stale,rate_valid=x.currency==='CNY'||!!fx&&!fx_stale,raw_amount=price!=null&&rate&&price_valid&&rate_valid?value(x.quantity,price,rate):null,financed_amount_cny=x.market==='US'&&rate?value(x.financed_amount||'0','1',rate):decimal('0'),amount=raw_amount===null?null:x.asset_type==='负债'?raw_amount.negated():raw_amount.minus(financed_amount_cny),market_clock=['CN','HK','US','CRYPTO','GOLD','FUND'].includes(x.market)?marketClock(x.market,now,holidays):null,quote_session=quote?quoteSession(x.market,quote.quoted_at,holidays):'missing',quote_status=manual?'manual_valuation':!quote?'missing':quote_stale?'stale':quote_session,daily_pnl=quote?.previous_close&&price_valid&&rate_valid?value(x.quantity,decimal(price).minus(decimal(quote.previous_close)).toFixed(),rate).times(x.asset_type==='负债'?-1:1).toFixed():null;return {...x,price:price??null,rate:rate??null,quote:quote??null,fx:fx??null,quote_stale,fx_stale,quote_age_minutes,fx_age_minutes,quote_session,quote_status,market_clock,daily_pnl,market_value:raw_amount?.toFixed()??null,financed_amount_cny:financed_amount_cny.toFixed(),amount:amount?.toFixed()??null,holding_pnl:x.market==='CASH'?'0':amount&&rate?value(x.quantity,decimal(price).minus(decimal(x.cost)).toFixed(),rate).times(x.asset_type==='负债'?-1:1).toFixed():null}});const complete=details.every(x=>x.amount!==null);return {details,complete,total:complete?money(total(details.map(x=>decimal(x.amount)))):null}}
async function update(env,all=false){const a=await rows(env.DB,'SELECT DISTINCT market,symbol,currency FROM assets');const work=a.filter(x=>markets[x.market]);for(const c of new Set(a.map(x=>x.currency).filter(x=>x!=='CNY')))work.push({market:'FX',symbol:c,currency:'CNY'});
const cursor=await env.DB.prepare("SELECT value FROM settings WHERE key='refresh_cursor'").first();const start=Number(cursor?.value||0)%Math.max(work.length,1);const batch=all?work:[...work.slice(start),...work.slice(0,start)].slice(0,6);const results=[];for(let i=0;i<batch.length;i+=4){results.push(...await Promise.all(batch.slice(i,i+4).map(async item=>{try{return {...item,ok:await refresh(item,env)}}catch(e){return {...item,ok:false,error:String(e.message)}}})))}if(!all)await env.DB.prepare("INSERT INTO settings VALUES('refresh_cursor',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(String((start+batch.length)%Math.max(work.length,1))).run();return results}
async function snapshot(env,d=day(),mode='manual',results=[]){
 if(day()!==d)return {ok:false,error:'已跨日，拒绝将次日行情写入前一天'};
 const v=await inventory(env);if(!v.complete||v.details.some(x=>x.quote_stale||x.fx_stale))return {ok:false,error:'行情或汇率缺失或过期，未生成快照'};
 if(day()!==d)return {ok:false,error:'已跨日，未生成快照'};
 if(await env.DB.prepare('SELECT day FROM deleted_snapshots WHERE day=?').bind(d).first())return {ok:false,error:'该日期已删除'};
 const yesterday=new Date(Date.parse(d+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 const prev=await env.DB.prepare('SELECT total FROM snapshots WHERE day=?').bind(yesterday).first();
 const flows=(await rows(env.DB,'SELECT amount FROM flows WHERE day=?',d)).map(x=>x.amount);
 const net=money(flows.reduce((s,x)=>s.plus(decimal(x)),decimal('0')));
 const daily=prev?money(pnl(v.total,prev.total,flows)):null;
 const failures=results.filter(x=>!x.ok).map(x=>x.market+' '+x.symbol+': '+x.error);
 const note=failures.length?'部分刷新失败，使用仍在有效期内的已存报价：'+failures.join('；'):'';
 if(day()!==d)return {ok:false,error:'已跨日，未生成快照'};
 await env.DB.prepare("INSERT INTO snapshots(day,total,details,created_at,daily_pnl,external_flow,capture_mode,refresh_note) SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM deleted_snapshots WHERE day=?) ON CONFLICT(day) DO UPDATE SET total=excluded.total,details=excluded.details,created_at=excluded.created_at,daily_pnl=excluded.daily_pnl,external_flow=excluded.external_flow,capture_mode=excluded.capture_mode,refresh_note=excluded.refresh_note WHERE snapshots.capture_mode='manual' AND excluded.capture_mode='scheduled'").bind(d,v.total,JSON.stringify(v.details),new Date().toISOString(),daily,net,mode,note,d).run();
 const saved=await env.DB.prepare('SELECT day,total,daily_pnl,capture_mode FROM snapshots WHERE day=?').bind(d).first();return saved?{ok:true,...saved}:{ok:false,error:'快照已删除'};
}
async function dailyCapture(env){const d=day(),local=new Date(Date.now()+28800000).toISOString().slice(11,16);if(local<'23:50')return {ok:false,error:'尚未到北京时间23:50'};const existing=await env.DB.prepare("SELECT day,total,daily_pnl FROM snapshots WHERE day=? AND capture_mode='scheduled'").bind(d).first();if(existing)return {ok:true,...existing,already_saved:true};if(await env.DB.prepare('SELECT day FROM deleted_snapshots WHERE day=?').bind(d).first())return {ok:true,skipped:'该日期已删除'};const results=await update(env,true);return snapshot(env,d,'scheduled',results)}
async function annualBaseline(env,y){
 if(!/^\d{4}$/.test(y)||Number(y)<1900||Number(y)>9999)throw Error('年份无效');
 const custom=await env.DB.prepare('SELECT value FROM settings WHERE key=?').bind('year_start:'+y).first();
 const snap=await env.DB.prepare('SELECT total FROM snapshots WHERE day=?').bind(y+'-01-01').first();
 const value=custom?.value?.trim()||null;
 return {year:y,year_start:value,snapshot:snap?.total??null,effective:value??snap?.total??null,source:value!==null?'custom':snap?'snapshot':'missing'};
}
async function overview(env){const v=await inventory(env),d=day(),prev=await env.DB.prepare('SELECT day,total FROM snapshots WHERE day<? ORDER BY day DESC LIMIT 1').bind(d).first(),year=d.slice(0,4)+'-01-01',baseline=await annualBaseline(env,d.slice(0,4));const fixed=await env.DB.prepare("SELECT daily_pnl FROM snapshots WHERE day=? AND capture_mode='scheduled'").bind(d).first();const daily=fixed?fixed.daily_pnl:prev&&prev.day===new Date(Date.now()+28800000-86400000).toISOString().slice(0,10)&&v.complete?money(pnl(v.total,prev.total,(await rows(env.DB,'SELECT amount FROM flows WHERE day>? AND day<=?',prev.day,d)).map(x=>x.amount))):null;const base=baseline.effective;const yearly=base!=null&&v.complete?money(pnl(v.total,base,(await rows(env.DB,'SELECT amount FROM flows WHERE day>? AND day<=?',year,d)).map(x=>x.amount))):null;return {...v,daily,yearly,annual_baseline:baseline,previous_day:prev?.day??null}}
const SESSION_AGE=86400;
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const sessionToken=req=>((req.headers.get('Cookie')||'').match(/(?:^|;\s*)qqq_session=([a-f0-9]{64})(?:;|$)/)||[])[1]||'';
// CF-Connecting-IP is trustworthy only when the origin is reachable exclusively through a trusted Cloudflare proxy.
const sessionIP=(req,env)=>env.TRUST_CF_IP==='1'?(req.headers.get('CF-Connecting-IP')||''):'';
const secureCookie=req=>new URL(req.url).protocol==='https:';
function cookie(req,value,age){return 'qqq_session='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(secureCookie(req)?'; Secure':'')}
const sessionResponse=(req,value,age)=>Response.json({ok:true},{headers:{'Cache-Control':'no-store','Set-Cookie':cookie(req,value,age)}});
async function authenticated(req,env){
 if(!env.ADMIN_TOKEN||env.ADMIN_TOKEN.length<32)return false;
 const t=sessionToken(req);if(!t)return false;
 const ip=sessionIP(req,env);if(env.TRUST_CF_IP==='1'&&!ip)return false;
 const row=await env.DB.prepare('SELECT expires_at,ip,password_version FROM login_sessions WHERE token_hash=?').bind(await digest(t)).first();
 return !!row&&row.expires_at>Math.floor(Date.now()/1000)&&row.ip===ip&&row.password_version===await digest(env.ADMIN_TOKEN);
}
async function loginSession(req,env){
 if(!env.ADMIN_TOKEN||env.ADMIN_TOKEN.length<32)return json({error:'服务器密码未配置'},503);
 const input=await req.json(),a=await digest(String(input.password||'')),b=await digest(env.ADMIN_TOKEN);
 let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
 if(diff)return json({error:'密码错误'},401);
 const ip=sessionIP(req,env);if(env.TRUST_CF_IP==='1'&&!ip)return json({error:'缺少可信客户端 IP'},403);
 const t=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join(''),now=Math.floor(Date.now()/1000);
 await env.DB.prepare('DELETE FROM login_sessions WHERE expires_at<=?').bind(now).run();
 await env.DB.prepare('INSERT INTO login_sessions(token_hash,expires_at,ip,password_version) VALUES(?,?,?,?)').bind(await digest(t),now+SESSION_AGE,ip,b).run();
 return sessionResponse(req,t,SESSION_AGE);
}
export default {async fetch(req,env){const u=new URL(req.url),p=u.pathname,m=req.method;if(!p.startsWith('/api/'))return env.ASSETS.fetch(req);try{
if(m!=='GET'&&m!=='HEAD'&&req.headers.get('Origin')&&req.headers.get('Origin')!==u.origin)return json({error:'拒绝跨站请求'},403);
if(p==='/api/login'&&m==='POST')return await loginSession(req,env);
if(p==='/api/logout'&&m==='POST'){const t=sessionToken(req);if(t)await env.DB.prepare('DELETE FROM login_sessions WHERE token_hash=?').bind(await digest(t)).run();return sessionResponse(req,'',0)}
if(p==='/api/internal/daily-capture'&&m==='POST'){if(!env.DAILY_CAPTURE_TOKEN||env.DAILY_CAPTURE_TOKEN.length<32||await digest(req.headers.get('X-Daily-Capture-Token')||'')!==await digest(env.DAILY_CAPTURE_TOKEN))return json({error:'未认证'},401);const result=await dailyCapture(env);return json(result,result.ok?200:409)}
if(!await authenticated(req,env))return json({error:'未认证'},401);
if(p==='/api/session'&&m==='GET')return json({ok:true});
if(p==='/api/overview'&&m==='GET')return json(await overview(env));
if(p==='/api/allocation'&&m==='GET'){
 const v=await inventory(env),groups={market:new Map(),currency:new Map(),sector:new Map(),type:new Map()};
 const labels={CN:'A股',HK:'港股',US:'美股',CRYPTO:'数字货币',GOLD:'黄金',FUND:'场外基金',CASH:'现金',MANUAL:'手动估值'};
 for(const x of v.details){const dimensions=[['market',labels[x.market]||x.market],['currency',x.currency],['type',x.asset_type||'证券']];if(x.market!=='CASH')dimensions.push(['sector',x.sector||'未分类']);for(const [key,label] of dimensions){
  const g=groups[key],item=g.get(label)||{name:label,count:0,value:decimal('0'),complete:true};
  item.count++;if(x.amount===null)item.complete=false;else item.value=item.value.plus(decimal(x.amount));g.set(label,item);
 }}
 const output={};for(const [key,g] of Object.entries(groups))output[key]=[...g.values()].sort((a,b)=>b.value.comparedTo(a.value)).map(({value,...x})=>({...x,value_cny:x.complete?money(value):null}));
 return json(output);
}
if(p==='/api/accounts'&&m==='GET'){
 const v=await inventory(env),map=new Map();
 for(const x of v.details){const a=map.get(x.account)||{name:x.account,assets:0,cash_assets:0,total_cny:decimal('0'),complete:true,cash:[]};a.assets++;if(x.market==='CASH'&&x.asset_type!=='负债'){a.cash_assets++;a.cash.push({id:x.id,name:x.name,currency:x.currency,balance:x.quantity})}if(x.amount===null)a.complete=false;else a.total_cny=a.total_cny.plus(decimal(x.amount));map.set(x.account,a)}
 return json([...map.values()].map(x=>({...x,total_cny:x.complete?money(x.total_cny):null})));
}


if(p==='/api/margin-accounts'&&m==='GET'){
 const list=await rows(env.DB,'SELECT m.*,c.name cash_asset_name,c.quantity cash_balance,l.name loan_asset_name,l.quantity loan_principal FROM margin_accounts m JOIN assets c ON c.id=m.cash_asset_id JOIN assets l ON l.id=m.loan_asset_id ORDER BY m.account_name'),v=await inventory(env);
 const result=[];for(const x of list){const held=v.details.filter(a=>a.account===x.account_name&&a.market==='US'&&a.currency==='USD'&&a.asset_type!=='负债'),positions=held.map(a=>({id:a.id,name:a.name,symbol:a.symbol,quantity:a.quantity,cost:a.cost,price:a.price,quote_stale:a.quote_stale})),complete=held.every(a=>a.price!==null&&!a.quote_stale),positionValue=complete?money(total(held.map(a=>decimal(a.quantity).times(decimal(a.price))))):null,equity=positionValue===null?null:money(decimal(positionValue).plus(decimal(x.cash_balance)).minus(decimal(x.loan_principal))),leverage=equity!==null&&decimal(equity).gt(0)?decimal(positionValue).div(decimal(equity)).toFixed(2):null;result.push({...x,positions,position_market_value:positionValue,net_equity_usd:equity,leverage,valuation_complete:complete})}
 return json(result);
}
if(p==='/api/margin-accounts'&&m==='POST'){
 const x=await req.json(),account=String(x.account_name||'').trim(),broker=String(x.broker_name||'').trim(),note=String(x.note||'').slice(0,200);
 if(!account||account.length>100||!broker||broker.length>100)throw Error('请填写有效的证券账户名称和券商名称');
 if(x.currency&&x.currency!=='USD')throw Error('融资账户目前仅支持 USD');
 if(await env.DB.prepare('SELECT id FROM margin_accounts WHERE account_name=? AND currency=?').bind(account,'USD').first())throw Error('该账户已经开通融资管理');
 const cashBalance=decimal(String(x.cash_balance??'0')),loanPrincipal=decimal(String(x.loan_principal??'0'));
 if(cashBalance.lt(0)||loanPrincipal.lt(0))throw Error('期初现金和融资欠款不能为负数');
 const positions=Array.isArray(x.positions)?x.positions:[];if(positions.length>50)throw Error('单次最多导入50项美股持仓');
 const seen=new Set(),prepared=[];for(const p0 of positions){const symbol=String(p0.symbol||'').trim().toUpperCase(),name=String(p0.name||symbol).trim(),quantity=decimal(String(p0.quantity||'0')),cost=decimal(String(p0.cost||'0'));if(!/^[A-Z0-9.=^-]{1,20}$/.test(symbol)||!name||name.length>100||quantity.lte(0)||cost.lt(0))throw Error('持仓格式错误：代码、名称、数量和成本请检查');if(seen.has(symbol))throw Error('持仓代码重复：'+symbol);seen.add(symbol);prepared.push({symbol,name,quantity:quantity.toFixed(),cost:cost.toFixed(),sector:String(p0.sector||'未分类').slice(0,60)})}
 const cashRows=await rows(env.DB,"SELECT * FROM assets WHERE market='CASH' AND account=? AND currency='USD' AND COALESCE(asset_type,'现金')<>'负债'",account);
 if(cashRows.length>1)throw Error('该账户存在多个美元现金资产，请先整理为一个');
 let cash=cashRows[0]||null;let cashVersionAfter=Number(cash?.version||0);const statements=[],created=new Date().toISOString(),marginId=crypto.randomUUID();
 if(cash){const used=await env.DB.prepare('SELECT (SELECT COUNT(*) FROM trades WHERE cash_asset_id=?)+(SELECT COUNT(*) FROM dividends WHERE cash_asset_id=?)+(SELECT COUNT(*) FROM cash_transfers WHERE from_asset_id=? OR to_asset_id=?) AS n').bind(cash.id,cash.id,cash.id,cash.id).first();if(Number(used?.n||0)>0&&cash.quantity!==cashBalance.toFixed())throw Error('该现金账户已有历史账本记录，不能覆盖余额；请先核对当前余额');if(cash.quantity!==cashBalance.toFixed()){statements.push(env.DB.prepare('UPDATE assets SET quantity=?,version=version+1 WHERE id=? AND version=?').bind(cashBalance.toFixed(),cash.id,cash.version||0));cashVersionAfter=Number(cash.version||0)+1;statements.push(fundChangeStatement(env,{action:'期初建账',category:'融资现金',entity_id:cash.id,entity_name:cash.name,account,currency:'USD',amount_before:cash.quantity,amount_after:cashBalance.toFixed(),amount_delta:cashBalance.minus(decimal(cash.quantity)).toFixed(),description:'融资账户期初现金余额导入',reference_id:marginId}))}}else{cash={id:crypto.randomUUID(),name:'美元现金'};statements.push(env.DB.prepare("INSERT INTO assets(id,name,market,symbol,currency,quantity,cost,account,manual_price,sector,asset_type) VALUES(?,?,'CASH','','USD',?,'0',?,'1','现金','现金')").bind(cash.id,cash.name,cashBalance.toFixed(),account));statements.push(fundChangeStatement(env,{action:'期初建账',category:'融资现金',entity_id:cash.id,entity_name:cash.name,account,currency:'USD',amount_before:'0',amount_after:cashBalance.toFixed(),amount_delta:cashBalance.toFixed(),description:'创建美元现金资产并导入期初余额',reference_id:marginId}))}
 let loan=await env.DB.prepare("SELECT * FROM assets WHERE market='CASH' AND account=? AND currency='USD' AND asset_type='负债' AND name='券商融资负债'").bind(account).first();let loanVersionAfter=Number(loan?.version||0);
 if(!loan){loan={id:crypto.randomUUID(),name:'券商融资负债'};statements.push(env.DB.prepare("INSERT INTO assets(id,name,market,symbol,currency,quantity,cost,account,manual_price,sector,asset_type) VALUES(?,?,'CASH','','USD',?,'0',?,'1','融资','负债')").bind(loan.id,loan.name,loanPrincipal.toFixed(),account))}else{if(await env.DB.prepare('SELECT id FROM margin_accounts WHERE loan_asset_id=?').bind(loan.id).first())throw Error('该融资负债已关联其他融资账户');if(loan.quantity!==loanPrincipal.toFixed()){statements.push(env.DB.prepare('UPDATE assets SET quantity=?,version=version+1 WHERE id=? AND version=?').bind(loanPrincipal.toFixed(),loan.id,loan.version||0));loanVersionAfter=Number(loan.version||0)+1}}
 for(const p of prepared){const existing=await env.DB.prepare("SELECT * FROM assets WHERE market='US' AND symbol=? AND currency='USD' AND account=?").bind(p.symbol,account).first();if(existing){const used=await env.DB.prepare('SELECT (SELECT COUNT(*) FROM trades WHERE asset_id=?)+(SELECT COUNT(*) FROM dividends WHERE asset_id=?)+(SELECT COUNT(*) FROM dividend_events WHERE asset_id=?) n').bind(existing.id,existing.id,existing.id).first();if(Number(used?.n||0)>0&&(existing.quantity!==p.quantity||existing.cost!==p.cost))throw Error(p.symbol+' 已有交易或分红历史，不能用期初导入覆盖；请保留当前持仓或另建账户');if(existing.quantity!==p.quantity||existing.cost!==p.cost||existing.name!==p.name)statements.push(env.DB.prepare('UPDATE assets SET name=?,quantity=?,cost=?,version=version+1 WHERE id=? AND version=?').bind(p.name,p.quantity,p.cost,existing.id,existing.version||0));statements.push(fundChangeStatement(env,{action:'期初导入',category:'融资持仓',entity_id:existing.id,entity_name:p.name,account,currency:'USD',amount_before:decimal(existing.quantity).times(decimal(existing.cost)).toFixed(),amount_after:decimal(p.quantity).times(decimal(p.cost)).toFixed(),amount_delta:'0',quantity_before:existing.quantity,quantity_after:p.quantity,description:'融资账户期初持仓导入；不作为外部入金或收益',reference_id:marginId}))}else{const id=crypto.randomUUID();statements.push(env.DB.prepare("INSERT INTO assets(id,name,market,symbol,currency,quantity,cost,account,manual_price,sector,asset_type) VALUES(?,?,'US',?,'USD',?,?,?,NULL,?,'证券')").bind(id,p.name,p.symbol,p.quantity,p.cost,account,p.sector));statements.push(fundChangeStatement(env,{action:'期初导入',category:'融资持仓',entity_id:id,entity_name:p.name,account,currency:'USD',amount_after:decimal(p.quantity).times(decimal(p.cost)).toFixed(),amount_delta:'0',quantity_after:p.quantity,description:'融资账户期初持仓导入；不作为外部入金或收益',reference_id:marginId}))}}
 statements.push(env.DB.prepare('INSERT INTO margin_accounts(id,account_name,broker_name,currency,cash_asset_id,loan_asset_id,enabled,created_at,note) VALUES(?,?,?,\'USD\',?,?,1,?,?)').bind(marginId,account,broker,cash.id,loan.id,created,note));
 if(!loanPrincipal.isZero()){statements.push(env.DB.prepare("INSERT INTO margin_transactions(id,margin_account_id,day,type,amount,principal_before,principal_after,reference_id,description,created_at,cash_asset_id,loan_asset_id,cash_version_after,loan_version_after) VALUES(?,?,?,'OPENING',?,'0',?,?,?,?,?,?,?,?)").bind(crypto.randomUUID(),marginId,day(),loanPrincipal.toFixed(),loanPrincipal.toFixed(),marginId,'导入期初融资欠款本金',created,cash.id,loan.id,cashVersionAfter,loanVersionAfter));statements.push(fundChangeStatement(env,{action:'期初建账',category:'融资本金',entity_id:loan.id,entity_name:loan.name,account,currency:'USD',amount_before:'0',amount_after:loanPrincipal.toFixed(),amount_delta:loanPrincipal.negated().toFixed(),description:'导入期初融资欠款本金；不包含利息',reference_id:marginId}))}
 await env.DB.batch(statements);return json({ok:true,id:marginId,cash_asset_id:cash.id,loan_asset_id:loan.id,positions:prepared.length},201);
}
if(p==='/api/margin-transactions'&&m==='GET')return json(await rows(env.DB,'SELECT t.*,m.account_name,m.broker_name FROM margin_transactions t JOIN margin_accounts m ON m.id=t.margin_account_id ORDER BY t.day DESC,t.created_at DESC LIMIT 2000'));
if(p==='/api/margin-transactions'&&m==='POST'){
 const x=await req.json(),account=await env.DB.prepare('SELECT * FROM margin_accounts WHERE id=? AND enabled=1').bind(String(x.margin_account_id||'')).first();if(!account)throw Error('融资账户不存在或已停用');
 const type=String(x.type||''),amount=decimal(String(x.amount||'0')),dayValue=String(x.day||'');if(!['BORROW','REPAY'].includes(type)||amount.lte(0))throw Error('请选择借款或还款，并填写大于0的金额');if(!/^\d{4}-\d{2}-\d{2}$/.test(dayValue)||Number.isNaN(Date.parse(dayValue+'T00:00:00Z')))throw Error('日期无效');
 const cash=await env.DB.prepare('SELECT * FROM assets WHERE id=?').bind(account.cash_asset_id).first(),loan=await env.DB.prepare('SELECT * FROM assets WHERE id=?').bind(account.loan_asset_id).first();if(!cash||!loan||cash.market!=='CASH'||cash.asset_type==='负债'||cash.currency!=='USD'||loan.market!=='CASH'||loan.asset_type!=='负债'||loan.currency!=='USD')throw Error('融资账户关联的现金或负债资产不存在或类型错误');
 const cashBefore=decimal(cash.quantity),loanBefore=decimal(loan.quantity);let cashAfter,loanAfter;
 if(type==='BORROW'){cashAfter=cashBefore.plus(amount);loanAfter=loanBefore.plus(amount)}else{if(amount.gt(cashBefore))throw Error('现金余额不足，无法偿还');if(amount.gt(loanBefore))throw Error('还款金额不能超过当前融资本金');cashAfter=cashBefore.minus(amount);loanAfter=loanBefore.minus(amount)}
 const cv=Number(cash.version||0),lv=Number(loan.version||0),id=crypto.randomUUID(),created=new Date().toISOString(),desc=String(x.note||'').slice(0,200)|| (type==='BORROW'?'手动登记融资借款':'手动登记偿还融资本金');
 await env.DB.batch([
  env.DB.prepare('UPDATE assets SET quantity=?,version=version+1 WHERE id=? AND version=? AND quantity=?').bind(cashAfter.toFixed(),cash.id,cv,cash.quantity),
  env.DB.prepare('UPDATE assets SET quantity=?,version=version+1 WHERE id=? AND version=? AND quantity=?').bind(loanAfter.toFixed(),loan.id,lv,loan.quantity),
  env.DB.prepare('INSERT INTO margin_transactions(id,margin_account_id,day,type,amount,principal_before,principal_after,reference_id,description,created_at,cash_asset_id,loan_asset_id,cash_version_after,loan_version_after) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,account.id,dayValue,type,amount.toFixed(),loanBefore.toFixed(),loanAfter.toFixed(),id,desc,created,cash.id,loan.id,cv+1,lv+1),
  fundChangeStatement(env,{day:dayValue,created_at:created,action:type==='BORROW'?'借款':'还款',category:'融资现金',entity_id:cash.id,entity_name:cash.name,account:account.account_name,currency:'USD',amount_before:cashBefore.toFixed(),amount_after:cashAfter.toFixed(),amount_delta:cashAfter.minus(cashBefore).toFixed(),description:desc,reference_id:id}),
  fundChangeStatement(env,{day:dayValue,created_at:created,action:type==='BORROW'?'借款':'还款',category:'融资本金',entity_id:loan.id,entity_name:loan.name,account:account.account_name,currency:'USD',amount_before:loanBefore.toFixed(),amount_after:loanAfter.toFixed(),amount_delta:loanBefore.minus(loanAfter).toFixed(),description:desc+'；仅记录本金，不计算利息',reference_id:id})
 ]);
 return json({ok:true,id,cash_balance:cashAfter.toFixed(),loan_principal:loanAfter.toFixed()},201);
}

if(p==='/api/assets'&&m==='GET')return json(await rows(env.DB,'SELECT * FROM assets'));
if(p==='/api/assets'&&m==='POST'){
 const x=asset(await req.json()),id=crypto.randomUUID(),base=manualAssetAmount(x);
 await env.DB.batch([
  env.DB.prepare('INSERT INTO assets(id,name,market,symbol,currency,quantity,cost,account,manual_price,sector,asset_type,financed_amount) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,x.name,x.market,x.symbol,x.currency,x.quantity,x.cost,x.account,x.manual_price,x.sector,x.asset_type,x.financed_amount),
  fundChangeStatement(env,{action:'新增',category:'资产管理',entity_id:id,entity_name:x.name,account:x.account,currency:x.currency,amount_after:base,amount_delta:base,quantity_after:x.quantity,description:'新增资产；按现金余额/成本金额/手动估值记录，不包含行情价格波动',reference_id:id})
 ]);
 return json({id},201)
}
if(p.startsWith('/api/assets/')&&(m==='PUT'||m==='DELETE')){
 const id=p.split('/').pop(),old=await env.DB.prepare('SELECT * FROM assets WHERE id=?').bind(id).first();
 if(!old)throw Error('资产不存在');
 if(await env.DB.prepare('SELECT id FROM margin_accounts WHERE cash_asset_id=? OR loan_asset_id=?').bind(id,id).first())throw Error('该资产仍关联旧版融资记录，请先核对旧版融资数据');
 if(m==='DELETE'){
  if(decimal(old.financed_amount||'0').gt(0))throw Error('该美股仍有未偿还融资金额，不能删除；请先将融资金额调整为0');
  const used=await env.DB.prepare('SELECT (SELECT COUNT(*) FROM trades WHERE asset_id=? OR cash_asset_id=?)+(SELECT COUNT(*) FROM dividends WHERE asset_id=? OR cash_asset_id=?)+(SELECT COUNT(*) FROM cash_transfers WHERE from_asset_id=? OR to_asset_id=?)+(SELECT COUNT(*) FROM dividend_events WHERE asset_id=?) AS n').bind(id,id,id,id,id,id,id).first();
  if(Number(used?.n||0)>0)throw Error('该资产已有交易或分红历史，不能删除；请保留资产档案');
  const before=manualAssetAmount(old),delta=decimal(before).negated().toFixed();
  await env.DB.batch([
   fundChangeStatement(env,{action:'删除',category:'资产管理',entity_id:id,entity_name:old.name,account:old.account,currency:old.currency,amount_before:before,amount_after:'0',amount_delta:delta,quantity_before:old.quantity,quantity_after:'0',description:'删除资产；按现金余额/成本金额/手动估值记录，不包含行情价格波动',reference_id:id}),
   env.DB.prepare('DELETE FROM assets WHERE id=?').bind(id)
  ]);
  return json({ok:true});
 }
 const x=asset(await req.json()),used=await env.DB.prepare('SELECT (SELECT COUNT(*) FROM trades WHERE asset_id=? OR cash_asset_id=?)+(SELECT COUNT(*) FROM dividends WHERE asset_id=? OR cash_asset_id=?)+(SELECT COUNT(*) FROM cash_transfers WHERE from_asset_id=? OR to_asset_id=?)+(SELECT COUNT(*) FROM dividend_events WHERE asset_id=?) AS n').bind(id,id,id,id,id,id,id).first();
 if(Number(used?.n||0)>0&&(x.market!==old.market||x.currency!==old.currency||x.account!==old.account||x.symbol!==old.symbol||x.asset_type!==(old.asset_type||'证券')))throw Error('该资产已有账本记录，不能修改市场、代码、币种、账户或资产类别；数量、成本和手动估值允许调整，并会写入资金变动审计');
 const oldBase=manualAssetAmount(old),newBase=manualAssetAmount(x),moneyChanged=['quantity','cost','manual_price','currency','market','account','asset_type','financed_amount'].some(k=>String(x[k]??'')!==String(old[k]??''));
 const delta=old.currency===x.currency?decimal(newBase).minus(oldBase).toFixed():'0';
 const description=[
  '手动修改资产金额/持仓；不记录行情价格涨跌',
  old.quantity!==x.quantity?'数量 '+old.quantity+' → '+x.quantity:'',
  old.cost!==x.cost?'单位成本 '+old.cost+' → '+x.cost:'',
  old.manual_price!==x.manual_price?'手动估值 '+(old.manual_price??'—')+' → '+(x.manual_price??'—'):'',
  old.account!==x.account?'账户 '+old.account+' → '+x.account:'',
  old.currency!==x.currency?'币种 '+old.currency+' → '+x.currency+'（差额不跨币种计算）':'',
  String(old.financed_amount||'0')!==x.financed_amount?'融资金额（USD） '+(old.financed_amount||'0')+' → '+x.financed_amount:''
 ].filter(Boolean).join('；');
 const statements=[env.DB.prepare('UPDATE assets SET name=?,market=?,symbol=?,currency=?,quantity=?,cost=?,account=?,manual_price=?,sector=?,asset_type=?,financed_amount=?,version=version+1 WHERE id=? AND version=?').bind(x.name,x.market,x.symbol,x.currency,x.quantity,x.cost,x.account,x.manual_price,x.sector,x.asset_type,x.financed_amount,id,old.version||0)];
 if(moneyChanged)statements.push(fundChangeAfterVersionStatement(env,{action:'手动调整',category:'资产金额调整',entity_id:id,entity_name:x.name,account:x.account,currency:old.currency,amount_before:oldBase,amount_after:newBase,amount_delta:delta,quantity_before:old.quantity,quantity_after:x.quantity,description,reference_id:id},id,(old.version||0)+1));
 const result=await env.DB.batch(statements);if(!result[0].meta?.changes)throw Error('资产已被其他操作修改，请刷新后重试');
 return json({ok:true});
}
if(p==='/api/source-configs'&&m==='GET')return json(await sourceConfigs(env.DB));
if(p.startsWith('/api/source-configs/')&&m==='PUT'){
 const id=p.split('/').pop(),old=await env.DB.prepare('SELECT * FROM market_source_configs WHERE id=?').bind(id).first();if(!old)throw Error('数据源不存在');
 const x=validateSourceConfig({...old,...await req.json(),id,market:old.market,adapter:old.adapter});
 await env.DB.prepare('UPDATE market_source_configs SET name=?,url_template=?,enabled=?,priority=?,updated_at=? WHERE id=?').bind(x.name,x.url_template,x.enabled,x.priority,new Date().toISOString(),id).run();
 return json({ok:true});
}
if(p==='/api/source-test'&&m==='POST'){
 const x=await req.json(),config=await env.DB.prepare('SELECT * FROM market_source_configs WHERE id=?').bind(String(x.id||'')).first();if(!config)throw Error('数据源不存在');
 const a={market:config.market,symbol:String(x.symbol||''),currency:String(x.currency||({CN:'CNY',HK:'HKD',US:'USD',CRYPTO:'USD',GOLD:'CNY',FUND:'CNY',FX:'CNY'}[config.market]||''))};
 if(config.market==='FX')a.symbol=String(x.symbol||'USD');
 const result=await testSource(config,a,env);
 await env.DB.prepare('INSERT INTO market_logs(market,symbol,source,ok,detail,created_at) VALUES(?,?,?,?,?,?)').bind(config.market,a.symbol,config.id,+result.ok,result.ok?'报价 '+result.quote.quoted_at:result.error,new Date().toISOString()).run();
 return json(result);
}
if(p==='/api/market-clock'&&m==='GET'){const now=Date.now(),holidays=await rows(env.DB,'SELECT market,day,name,kind,close_minute FROM market_holidays');return json({as_of:new Date(now).toISOString(),markets:['CN','HK','US','CRYPTO','GOLD','FUND','FX'].map(x=>marketClock(x,now,holidays))})}
if(p==='/api/market-holidays'&&m==='GET')return json(await rows(env.DB,'SELECT * FROM market_holidays ORDER BY day DESC,market'));
if(p==='/api/market-holidays'&&m==='POST'){
 const x=await req.json(),market=String(x.market||''),date=String(x.day||''),name=String(x.name||'').trim(),kind=String(x.kind||'closed'),close=kind==='early_close'?Number(x.close_minute):null;
 if(!['CN','HK','US'].includes(market)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date||!name||name.length>80||!['closed','early_close'].includes(kind)||kind==='early_close'&&(!Number.isInteger(close)||close<1||close>1439)||kind==='early_close'&&market!=='US')throw Error('交易日历参数无效');
 await env.DB.prepare('INSERT INTO market_holidays(market,day,name,kind,close_minute,source_url,updated_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(market,day) DO UPDATE SET name=excluded.name,kind=excluded.kind,close_minute=excluded.close_minute,source_url=excluded.source_url,updated_at=excluded.updated_at').bind(market,date,name,kind,close,String(x.source_url||'').slice(0,500),new Date().toISOString()).run();return json({ok:true});
}
if(p.startsWith('/api/market-holidays/')&&m==='DELETE'){const parts=p.split('/'),market=parts[parts.length-2],date=parts[parts.length-1];if(!['CN','HK','US'].includes(market)||!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('交易日历参数无效');await env.DB.prepare('DELETE FROM market_holidays WHERE market=? AND day=?').bind(market,date).run();return json({ok:true})}
if(p==='/api/source-quotes'&&m==='GET'){const list=await rows(env.DB,'SELECT * FROM source_quotes ORDER BY market,symbol,source_id'),holidays=await rows(env.DB,'SELECT market,day,name,kind,close_minute FROM market_holidays');return json(list.map(x=>({...x,session:quoteSession(x.market,x.quoted_at,holidays),market_clock:['CN','HK','US','CRYPTO','GOLD','FUND'].includes(x.market)?marketClock(x.market,Date.now(),holidays):null,age_minutes:Math.max(0,Math.floor((Date.now()-Date.parse(x.quoted_at))/60000))})));}
if(p==='/api/refresh'&&m==='POST')return json(await update(env));
if(p==='/api/probe'&&m==='POST'){const x=await req.json();const a=asset({...x,name:'probe',quantity:'1',cost:'0'});return json(await probe(a,env))}
if(p==='/api/quotes'&&m==='GET'){const list=await rows(env.DB,'SELECT * FROM quotes ORDER BY market,symbol'),holidays=await rows(env.DB,'SELECT market,day,name,kind,close_minute FROM market_holidays');return json(list.map(x=>({...x,session:quoteSession(x.market,x.quoted_at,holidays),market_clock:['CN','HK','US','CRYPTO','GOLD','FUND'].includes(x.market)?marketClock(x.market,Date.now(),holidays):null,age_minutes:Math.max(0,Math.floor((Date.now()-Date.parse(x.quoted_at))/60000))})));}
if(p==='/api/logs'&&m==='GET')return json(await rows(env.DB,'SELECT * FROM market_logs ORDER BY id DESC LIMIT 100'));
if(p==='/api/snapshots'&&m==='GET')return json(await rows(env.DB,'SELECT day,total,created_at,daily_pnl,external_flow,capture_mode,refresh_note FROM snapshots ORDER BY day DESC LIMIT 366'));
if(p==='/api/snapshots'&&m==='POST'){const d=day(),results=await update(env,true);return json(await snapshot(env,d,'manual',results))}
if(p.startsWith('/api/snapshots/')&&m==='DELETE'){const d=p.split('/').pop();if(!/^\d{4}-\d{2}-\d{2}$/.test(d))throw Error('无效日期');await env.DB.batch([env.DB.prepare('INSERT OR IGNORE INTO deleted_snapshots VALUES(?)').bind(d),env.DB.prepare('DELETE FROM snapshots WHERE day=?').bind(d)]);return json({ok:true})}

if(p==='/api/trades'&&m==='POST'){
 const x=await req.json(),a=await env.DB.prepare('SELECT * FROM assets WHERE id=?').bind(String(x.asset_id||'')).first();
 if(!a)throw Error('找不到对应资产');
 if(!['CN','HK','US'].includes(a.market))throw Error('现金或手动估值资产暂不支持证券交易录入');
 const t=validateTrade(x,a.quantity,a.cost),id=crypto.randomUUID(),created=new Date().toISOString(),dayValue=String(x.day||'');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(dayValue)||Number.isNaN(Date.parse(dayValue+'T00:00:00Z')))throw Error('交易日期无效');
 const cashRows=await rows(env.DB,"SELECT * FROM assets WHERE market='CASH' AND account=? AND currency=? AND COALESCE(asset_type,'现金')<>'负债'",a.account,a.currency);
 if(cashRows.length!==1)throw Error(cashRows.length?'同一账户和币种存在多个现金资产，请先整理':'请先在同一账户创建对应币种的现金资产');
 const cash=cashRows[0],marginEligible=a.market==='US'&&['证券','场内ETF'].includes(a.asset_type||'证券');
 const financedBefore=decimal(String(a.financed_amount||'0'));
 let movement,financedAfter=financedBefore,financedChange=decimal('0');
 if(marginEligible){
  movement=t.side==='BUY'?marginBuySettlement(t.quantity,t.price,t.fee,cash.quantity,financedBefore.toFixed()):marginSellSettlement(t.quantity,t.price,t.fee,cash.quantity,financedBefore.toFixed());
  financedAfter=decimal(movement.loanBalance);financedChange=financedAfter.minus(financedBefore);
 }else{
  if(!financedBefore.isZero())throw Error('只有美股证券/场内ETF可以设置融资金额');
  const normal=cashForTrade(t.quantity,t.price,t.fee,t.side,cash.quantity);
  movement={cashChange:normal.change,cashBalance:normal.balance};
 }
 const cashChange=decimal(movement.cashChange),nextCash=decimal(movement.cashBalance);
 const cashVersion=Number(cash.version||0),assetVersion=Number(a.version||0),note=String(x.note||'').slice(0,200);
 const statements=[
  env.DB.prepare('UPDATE assets SET quantity=?,cost=?,financed_amount=?,version=version+1 WHERE id=? AND version=? AND quantity=? AND cost=? AND financed_amount=? AND EXISTS(SELECT 1 FROM assets WHERE id=? AND version=? AND quantity=?)').bind(t.nextQuantity,t.nextCost,financedAfter.toFixed(),a.id,assetVersion,a.quantity,a.cost,financedBefore.toFixed(),cash.id,cashVersion,cash.quantity),
  env.DB.prepare('UPDATE assets SET quantity=?,version=version+1 WHERE id=? AND version=? AND quantity=? AND EXISTS(SELECT 1 FROM assets WHERE id=? AND version=? AND quantity=? AND financed_amount=?)').bind(nextCash.toFixed(),cash.id,cashVersion,cash.quantity,a.id,assetVersion+1,t.nextQuantity,financedAfter.toFixed()),
  env.DB.prepare('INSERT INTO trades(id,asset_id,day,side,quantity,price,fee,realized_pnl,note,created_at,cash_asset_id,cash_change,asset_version_after,cash_version_after,before_quantity,before_cost,before_cash_quantity,margin_account_id,loan_asset_id,loan_change,before_loan_quantity,loan_version_after,before_financed_amount) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,a.id,dayValue,t.side,t.quantity,t.price,t.fee,t.realized,note,created,cash.id,cashChange.toFixed(),assetVersion+1,cashVersion+1,a.quantity,a.cost,cash.quantity,null,null,'0',null,null,financedBefore.toFixed()),
  fundChangeStatement(env,{day:dayValue,created_at:created,action:'录入',category:'证券交易',entity_id:a.id,entity_name:a.name,account:a.account,currency:a.currency,amount_before:cash.quantity,amount_after:nextCash.toFixed(),amount_delta:cashChange.toFixed(),quantity_before:cash.quantity,quantity_after:nextCash.toFixed(),description:(t.side==='BUY'?'买入 ':'卖出 ')+t.quantity+' 股，成交价 '+t.price+'，手续费 '+t.fee+'；现金账户 '+cash.name+(marginEligible?'；按该美股融资金额自动结算':''),reference_id:id})
 ];
 if(!financedChange.isZero()){
  const borrowed=financedChange.gt(0),abs=financedChange.abs().toFixed();
  statements.push(fundChangeStatement(env,{day:dayValue,created_at:created,action:borrowed?'自动增加融资':'自动偿还融资',category:'美股融资本金',entity_id:a.id,entity_name:a.name,account:a.account,currency:'USD',amount_before:financedBefore.toFixed(),amount_after:financedAfter.toFixed(),amount_delta:financedBefore.minus(financedAfter).toFixed(),description:borrowed?'买入资金超过现金余额，自动增加该持仓融资本金 '+abs+' USD':'卖出所得优先偿还该持仓融资本金 '+abs+' USD；不计算利息',reference_id:id}));
 }
 await env.DB.batch(statements);
 return json({id,quantity:t.nextQuantity,average_cost:t.nextCost,realized_pnl:t.realized,cash_balance:nextCash.toFixed(),cash_change:cashChange.toFixed(),margin_borrowed:financedChange.gt(0)?financedChange.toFixed():'0',margin_repaid:financedChange.lt(0)?financedChange.abs().toFixed():'0',loan_principal:marginEligible?financedAfter.toFixed():null},201);
}
if(p==='/api/trades'&&m==='GET')return json(await rows(env.DB,'SELECT t.*,a.name asset_name,a.symbol,a.currency,ca.name cash_asset_name FROM trades t JOIN assets a ON a.id=t.asset_id LEFT JOIN assets ca ON ca.id=t.cash_asset_id ORDER BY t.day DESC,t.created_at DESC LIMIT 2000'));

if(p.startsWith('/api/trades/')&&m==='DELETE'){
 const id=p.split('/').pop(),t=await env.DB.prepare('SELECT * FROM trades WHERE id=?').bind(id).first();if(!t)throw Error('交易记录不存在');
 if(t.before_quantity===null||t.before_cost===null||t.before_cash_quantity===null||t.before_financed_amount===null)throw Error('该历史交易没有完整的余额恢复基准，不能安全删除');
 const a=await env.DB.prepare('SELECT * FROM assets WHERE id=?').bind(t.asset_id).first(),cash=t.cash_asset_id?await env.DB.prepare('SELECT * FROM assets WHERE id=?').bind(t.cash_asset_id).first():null;
 if(!a||!cash)throw Error('交易关联资产或现金账户不存在');
 if(Number(a.version||0)!==Number(t.asset_version_after)||Number(cash.version||0)!==Number(t.cash_version_after))throw Error('该交易之后已有其他资产操作，不能直接删除；请保留记录并通过新交易调整');
 let loan=null;if(t.margin_account_id){if(t.before_loan_quantity===null||t.loan_version_after===null||!t.loan_asset_id)throw Error('该旧版融资交易没有融资负债恢复基准，不能安全删除');loan=await env.DB.prepare('SELECT * FROM assets WHERE id=?').bind(t.loan_asset_id).first();if(!loan||Number(loan.version||0)!==Number(t.loan_version_after))throw Error('该交易之后融资负债已有其他操作，不能直接删除')}
 const beforeFinanced=decimal(t.before_financed_amount),currentFinanced=decimal(a.financed_amount||'0'),reverse=decimal(t.cash_change||'0').negated().toFixed(),statements=[
  env.DB.prepare('UPDATE assets SET quantity=?,cost=?,financed_amount=?,version=version+1 WHERE id=? AND version=?').bind(t.before_quantity,t.before_cost,beforeFinanced.toFixed(),a.id,a.version),
  env.DB.prepare('UPDATE assets SET quantity=?,version=version+1 WHERE id=? AND version=?').bind(t.before_cash_quantity,cash.id,cash.version),
  fundChangeStatement(env,{day:day(),action:'删除',category:'证券交易',entity_id:a.id,entity_name:a.name,account:a.account,currency:a.currency,amount_before:cash.quantity,amount_after:t.before_cash_quantity,amount_delta:reverse,quantity_before:cash.quantity,quantity_after:t.before_cash_quantity,description:'删除交易并恢复录入前的持仓成本、融资金额及现金余额；原交易日 '+t.day,reference_id:id})
 ];
 if(!currentFinanced.minus(beforeFinanced).isZero())statements.push(fundChangeStatement(env,{day:day(),action:'冲回',category:'美股融资本金',entity_id:a.id,entity_name:a.name,account:a.account,currency:'USD',amount_before:currentFinanced.toFixed(),amount_after:beforeFinanced.toFixed(),amount_delta:currentFinanced.minus(beforeFinanced).toFixed(),description:'删除证券交易，恢复交易前该美股的融资本金；不涉及利息',reference_id:id}));
 if(loan){const before=decimal(t.before_loan_quantity),current=decimal(loan.quantity),change=decimal(t.loan_change||'0');statements.push(env.DB.prepare('UPDATE assets SET quantity=?,version=version+1 WHERE id=? AND version=?').bind(before.toFixed(),loan.id,loan.version));if(!change.isZero()){statements.push(env.DB.prepare("INSERT INTO margin_transactions(id,margin_account_id,day,type,amount,principal_before,principal_after,reference_id,description,created_at,cash_asset_id,loan_asset_id,cash_version_after,loan_version_after) VALUES(?,?,?,'REVERSAL',?,?,?,?,?,?,?,?,?,?)").bind(crypto.randomUUID(),t.margin_account_id,day(),change.abs().toFixed(),current.toFixed(),before.toFixed(),id,'删除旧版融资证券交易，冲回原融资借款/还款',new Date().toISOString(),cash.id,loan.id,Number(cash.version||0)+1,Number(loan.version||0)+1));statements.push(fundChangeStatement(env,{action:'冲回',category:'融资本金',entity_id:loan.id,entity_name:loan.name,account:a.account,currency:a.currency,amount_before:current.toFixed(),amount_after:before.toFixed(),amount_delta:change.toFixed(),description:'删除旧版融资证券交易，恢复原融资本金；不涉及利息',reference_id:id}))}}
 statements.push(env.DB.prepare('DELETE FROM trades WHERE id=?').bind(id));await env.DB.batch(statements);return json({ok:true});
}
if(p==='/api/dividend-events'&&m==='GET')return json(await rows(env.DB,'SELECT e.*,a.name asset_name,a.symbol,a.quantity current_quantity FROM dividend_events e JOIN assets a ON a.id=e.asset_id ORDER BY e.pay_date DESC,e.ex_date DESC'));
if(p==='/api/dividend-events'&&m==='POST'){
 const x=await req.json(),a=await env.DB.prepare('SELECT * FROM assets WHERE id=?').bind(String(x.asset_id||'')).first();if(!a||!['CN','HK','US'].includes(a.market))throw Error('请选择有效的证券资产');
 const ex=String(x.ex_date||''),pay=String(x.pay_date||''),per=decimal(String(x.per_share));
 if(!/^\d{4}-\d{2}-\d{2}$/.test(ex)||!/^\d{4}-\d{2}-\d{2}$/.test(pay)||Number.isNaN(Date.parse(ex+'T00:00:00Z'))||Number.isNaN(Date.parse(pay+'T00:00:00Z'))||pay<ex)throw Error('除权日或派息日无效，派息日不能早于除权日');
 if(per.lte(0))throw Error('每股分红必须大于0');
 const shares=decimal(a.quantity);if(shares.lte(0))throw Error('当前持仓数量为0，无法预估分红');
 const id=crypto.randomUUID(),gross=shares.times(per);
 await env.DB.prepare('INSERT INTO dividend_events(id,asset_id,ex_date,pay_date,currency,per_share,expected_shares,expected_gross,status,note,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind(id,a.id,ex,pay,a.currency,per.toFixed(),shares.toFixed(),gross.toFixed(),'planned',String(x.note||'').slice(0,200),new Date().toISOString()).run();
 return json({id,expected_shares:shares.toFixed(),expected_gross:gross.toFixed(),currency:a.currency},201);
}
if(p.startsWith('/api/dividend-events/')&&m==='PUT'){
 const id=p.split('/').pop(),x=await req.json(),status=String(x.status||'');if(!['planned','paid','cancelled'].includes(status))throw Error('分红计划状态无效');
 const result=await env.DB.prepare('UPDATE dividend_events SET status=? WHERE id=?').bind(status,id).run();if(!result.meta?.changes)throw Error('分红计划不存在');return json({ok:true});
}
if(p==='/api/dividends'&&m==='GET')return json(await rows(env.DB,'SELECT d.*,a.name asset_name,a.symbol,ca.name cash_asset_name FROM dividends d JOIN assets a ON a.id=d.asset_id LEFT JOIN assets ca ON ca.id=d.cash_asset_id ORDER BY d.day DESC,d.created_at DESC LIMIT 2000'));
if(p.startsWith('/api/dividends/')&&m==='DELETE'){
 const id=p.split('/').pop(),d=await env.DB.prepare('SELECT * FROM dividends WHERE id=?').bind(id).first();if(!d)throw Error('分红记录不存在');
 if(!d.cash_asset_id||d.cash_version_after===null)throw Error('该历史分红没有现金恢复基准，不能安全删除');
 const cash=await env.DB.prepare('SELECT * FROM assets WHERE id=?').bind(d.cash_asset_id).first();if(!cash)throw Error('关联现金账户不存在');
 if(Number(cash.version||0)!==Number(d.cash_version_after))throw Error('分红之后现金账户已有其他操作，不能直接删除');
 const next=decimal(cash.quantity).minus(decimal(d.net_amount));if(next.lt(0))throw Error('恢复分红后现金余额将为负数，拒绝删除');
 await env.DB.batch([
  env.DB.prepare('UPDATE assets SET quantity=?,version=version+1 WHERE id=? AND version=?').bind(next.toFixed(),cash.id,cash.version),
  fundChangeStatement(env,{action:'删除',category:'现金分红',entity_id:d.asset_id,entity_name:'现金分红',account:cash.account,currency:d.currency,amount_before:cash.quantity,amount_after:next.toFixed(),amount_delta:decimal(d.net_amount).negated().toFixed(),quantity_before:cash.quantity,quantity_after:next.toFixed(),description:'删除分红记录并冲回税后到账金额 '+d.net_amount,reference_id:id}),
  env.DB.prepare('DELETE FROM dividends WHERE id=?').bind(id)
 ]);
 return json({ok:true});
}
if(p==='/api/dividends'&&m==='POST'){
 const x=await req.json(),a=await env.DB.prepare('SELECT * FROM assets WHERE id=?').bind(String(x.asset_id||'')).first();
 if(!a)throw Error('找不到对应资产');
 if(!['CN','HK','US'].includes(a.market))throw Error('只有证券资产可以登记分红');
 const d=validateDividend(x),dayValue=String(x.day||'');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(dayValue)||Number.isNaN(Date.parse(dayValue+'T00:00:00Z')))throw Error('分红到账日期无效');
 const cashRows=await rows(env.DB,"SELECT * FROM assets WHERE market='CASH' AND account=? AND currency=? AND COALESCE(asset_type,'现金')<>'负债'",a.account,a.currency);
 if(cashRows.length!==1)throw Error(cashRows.length?'同一账户和币种存在多个现金资产，请先整理':'请先在同一账户创建对应币种的现金资产');
 const cash=cashRows[0],movement=cashForDividend(d.net,cash.quantity),nextCash=decimal(movement.balance),cashVersion=Number(cash.version||0),assetVersion=Number(a.version||0),id=crypto.randomUUID();
 await env.DB.batch([
  env.DB.prepare('UPDATE assets SET quantity=?,version=version+1 WHERE id=? AND version=? AND quantity=? AND EXISTS(SELECT 1 FROM assets WHERE id=? AND version=?)').bind(nextCash.toFixed(),cash.id,cashVersion,cash.quantity,a.id,assetVersion),
  env.DB.prepare('INSERT INTO dividends(id,asset_id,day,currency,gross_amount,tax_amount,net_amount,note,created_at,cash_asset_id,asset_version_after,cash_version_after) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,a.id,dayValue,a.currency,d.gross,d.tax,d.net,String(x.note||'').slice(0,200),new Date().toISOString(),cash.id,assetVersion,cashVersion+1),
  fundChangeStatement(env,{day:dayValue,action:'录入',category:'现金分红',entity_id:a.id,entity_name:a.name,account:a.account,currency:a.currency,amount_before:cash.quantity,amount_after:nextCash.toFixed(),amount_delta:d.net,quantity_before:cash.quantity,quantity_after:nextCash.toFixed(),description:'现金分红到账；税前 '+d.gross+'，税费 '+d.tax+'，税后 '+d.net,reference_id:id})
 ]);
 return json({id,...d,cash_balance:nextCash.toFixed()},201);
}
if(p==='/api/cash-transfers'&&m==='GET')return json(await rows(env.DB,'SELECT t.*,f.name from_name,to_a.name to_name FROM cash_transfers t JOIN assets f ON f.id=t.from_asset_id JOIN assets to_a ON to_a.id=t.to_asset_id ORDER BY t.day DESC,t.created_at DESC LIMIT 2000'));
if(p.startsWith('/api/cash-transfers/')&&m==='DELETE'){
 const id=p.split('/').pop(),t=await env.DB.prepare('SELECT * FROM cash_transfers WHERE id=?').bind(id).first();if(!t)throw Error('划转记录不存在');
 const from=await env.DB.prepare('SELECT * FROM assets WHERE id=?').bind(t.from_asset_id).first(),to=await env.DB.prepare('SELECT * FROM assets WHERE id=?').bind(t.to_asset_id).first();if(!from||!to)throw Error('划转账户不存在');
 if(t.from_version_after===null||t.to_version_after===null)throw Error('该历史划转没有余额恢复基准，不能安全删除');
 if(Number(from.version||0)!==Number(t.from_version_after)||Number(to.version||0)!==Number(t.to_version_after))throw Error('划转之后账户已有其他操作，不能直接删除');
 const nextFrom=decimal(from.quantity).plus(decimal(t.amount)).plus(decimal(t.fee)),nextTo=decimal(to.quantity).minus(decimal(t.amount));if(nextTo.lt(0))throw Error('恢复划转后转入账户余额将为负数，拒绝删除');
 const beforeTotal=decimal(from.quantity).plus(decimal(to.quantity)),afterTotal=nextFrom.plus(nextTo);
 await env.DB.batch([
  env.DB.prepare('UPDATE assets SET quantity=?,version=version+1 WHERE id=? AND version=?').bind(nextFrom.toFixed(),from.id,from.version),
  env.DB.prepare('UPDATE assets SET quantity=?,version=version+1 WHERE id=? AND version=?').bind(nextTo.toFixed(),to.id,to.version),
  fundChangeStatement(env,{action:'删除',category:'账户划转',entity_id:from.id,entity_name:from.name+' → '+to.name,account:from.account+' → '+to.account,currency:t.currency,amount_before:beforeTotal.toFixed(),amount_after:afterTotal.toFixed(),amount_delta:afterTotal.minus(beforeTotal).toFixed(),quantity_before:from.quantity,quantity_after:nextFrom.toFixed(),description:'删除内部划转并恢复转出/转入账户余额；原划转金额 '+t.amount+'，手续费 '+t.fee,reference_id:id}),
  env.DB.prepare('DELETE FROM cash_transfers WHERE id=?').bind(id)
 ]);
 return json({ok:true});
}
if(p==='/api/cash-transfers'&&m==='POST'){
 const x=await req.json(),from=await env.DB.prepare('SELECT * FROM assets WHERE id=?').bind(String(x.from_asset_id||'')).first(),to=await env.DB.prepare('SELECT * FROM assets WHERE id=?').bind(String(x.to_asset_id||'')).first();
 if(!from||!to||from.id===to.id)throw Error('请选择两个不同的现金账户');
 if(from.market!=='CASH'||to.market!=='CASH'||from.asset_type==='负债'||to.asset_type==='负债'||from.currency!==to.currency)throw Error('仅支持相同币种的现金账户之间划转，不能选择融资负债');
 const amount=decimal(String(x.amount)),fee=decimal(String(x.fee??'0')),movement=cashTransfer(amount.toFixed(),fee.toFixed(),from.quantity,to.quantity),nextFrom=decimal(movement.from),nextTo=decimal(movement.to),dayValue=String(x.day||'');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(dayValue)||Number.isNaN(Date.parse(dayValue+'T00:00:00Z')))throw Error('划转日期无效');
 const fv=Number(from.version||0),tv=Number(to.version||0),id=crypto.randomUUID();
 await env.DB.batch([
  env.DB.prepare('UPDATE assets SET quantity=?,version=version+1 WHERE id=? AND version=? AND quantity=? AND EXISTS(SELECT 1 FROM assets WHERE id=? AND version=? AND quantity=?)').bind(nextFrom.toFixed(),from.id,fv,from.quantity,to.id,tv,to.quantity),
  env.DB.prepare('UPDATE assets SET quantity=?,version=version+1 WHERE id=? AND version=? AND quantity=? AND EXISTS(SELECT 1 FROM assets WHERE id=? AND version=?)').bind(nextTo.toFixed(),to.id,tv,to.quantity,from.id,fv+1),
  env.DB.prepare('INSERT INTO cash_transfers(id,day,from_asset_id,to_asset_id,currency,amount,fee,note,created_at,from_version_after,to_version_after) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind(id,dayValue,from.id,to.id,from.currency,amount.toFixed(),fee.toFixed(),String(x.note||'').slice(0,200),new Date().toISOString(),fv+1,tv+1),
  fundChangeStatement(env,{day:dayValue,action:'录入',category:'账户划转',entity_id:from.id,entity_name:from.name+' → '+to.name,account:from.account+' → '+to.account,currency:from.currency,amount_before:decimal(from.quantity).plus(decimal(to.quantity)).toFixed(),amount_after:nextFrom.plus(nextTo).toFixed(),amount_delta:nextFrom.plus(nextTo).minus(decimal(from.quantity).plus(decimal(to.quantity))).toFixed(),quantity_before:from.quantity,quantity_after:nextFrom.toFixed(),description:'内部划转 '+amount.toFixed()+'；手续费 '+fee.toFixed()+'；转入账户余额 '+nextTo.toFixed(),reference_id:id})
 ]);
 return json({id,from_balance:nextFrom.toFixed(),to_balance:nextTo.toFixed()},201);
}
if(p==='/api/returns'&&m==='GET'){
 const period=u.searchParams.get('period')||'ytd',today=day(),target=new Date(today+'T00:00:00Z');
 if(period==='ytd')target.setUTCMonth(0,1);else if(period==='1y')target.setUTCDate(target.getUTCDate()-365);else if(period!=='all')throw Error('不支持的收益周期');
 const targetDay=target.toISOString().slice(0,10),snaps=await rows(env.DB,'SELECT day,total FROM snapshots WHERE day<=? ORDER BY day',today);
 let start;
 if(period==='ytd'){const baseline=await annualBaseline(env,today.slice(0,4));if(baseline.effective===null)return json({available:false,reason:'缺少年度自定义基准及1月1日快照'});start={day:targetDay,total:baseline.effective};}
 else {if(!snaps.length)return json({available:false,reason:'尚无资产快照，暂时无法计算收益率'});start=period==='all'?snaps[0]:(snaps.filter(x=>x.day<=targetDay).at(-1)||snaps[0]);}
 const current=await inventory(env);if(!current.complete)return json({available:false,reason:'当前行情或汇率不完整，无法计算收益率'});
 if(today<=start.day)return json({available:false,reason:'所选周期内至少需要两个不同日期的估值'});
 const flows=await rows(env.DB,'SELECT day,amount,note FROM flows WHERE day>? AND day<=? ORDER BY day',start.day,today);
 const dietz=modifiedDietz(start.total,current.total,flows,start.day,today),moneyWeighted=xirr(start.total,current.total,flows,start.day,today);
 return json({available:true,period,start_day:start.day,end_day:today,beginning_value:start.total,ending_value:current.total,external_flows:money(flows.reduce((a,x)=>a.plus(decimal(x.amount)),decimal('0'))),modified_dietz_pct:dietz,xirr_pct:moneyWeighted,flow_count:flows.length,method:'Modified Dietz + XIRR',note:'基于已保存快照和登记的外部资金流水；未登记的外部入金/出金会影响结果。'});
}
if(p==='/api/returns-calendar'&&m==='GET'){
 const month=String(u.searchParams.get('month')||day().slice(0,7));if(!/^\d{4}-\d{2}$/.test(month))throw Error('月份格式无效');
 const start=month+'-01',end=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10);
 const [snaps,divs,trades,flows]=await Promise.all([
  rows(env.DB,'SELECT day,total,daily_pnl FROM snapshots WHERE day>=? AND day<=? ORDER BY day',start,end),
  rows(env.DB,'SELECT d.day,d.currency,d.net_amount,a.name FROM dividends d JOIN assets a ON a.id=d.asset_id WHERE d.day>=? AND d.day<=? ORDER BY d.day',start,end),
  rows(env.DB,"SELECT t.day,a.currency,t.realized_pnl,a.name FROM trades t JOIN assets a ON a.id=t.asset_id WHERE t.side='SELL' AND t.day>=? AND t.day<=? ORDER BY t.day",start,end),
  rows(env.DB,'SELECT day,amount,note FROM flows WHERE day>=? AND day<=? ORDER BY day',start,end)
 ]);
 const events=new Map();const add=(d,x)=>{const v=events.get(d)||{day:d,dividends:[],realized:[],flows:[],snapshot:null};x(v);events.set(d,v)};
 for(const x of divs)add(x.day,v=>v.dividends.push(x));
 for(const x of trades)add(x.day,v=>v.realized.push(x));
 for(const x of flows)add(x.day,v=>v.flows.push(x));
 for(const x of snaps)add(x.day,v=>{v.snapshot=x.total;v.daily_pnl=x.daily_pnl});
 return json({month,days:[...events.values()].sort((a,b)=>a.day.localeCompare(b.day))});
}
if(p==='/api/performance'&&m==='GET'){
 const trades=await rows(env.DB,"SELECT a.currency,t.realized_pnl FROM trades t JOIN assets a ON a.id=t.asset_id WHERE t.side='SELL'");
 const divRows=await rows(env.DB,'SELECT currency,gross_amount,tax_amount,net_amount,day FROM dividends');
 const group=(items,fields)=>{const map=new Map();for(const item of items){const key=fields(item),entry=map.get(key)||{currency:key,count:0,gross:decimal('0'),tax:decimal('0'),net:decimal('0'),amount:decimal('0')};entry.count++;if(item.realized_pnl!==undefined)entry.amount=entry.amount.plus(decimal(item.realized_pnl));if(item.gross_amount!==undefined){entry.gross=entry.gross.plus(decimal(item.gross_amount));entry.tax=entry.tax.plus(decimal(item.tax_amount));entry.net=entry.net.plus(decimal(item.net_amount));}map.set(key,entry)}return [...map.values()].map(x=>({currency:x.currency,count:x.count,amount:x.amount.toFixed(),gross:x.gross.toFixed(),tax:x.tax.toFixed(),net:x.net.toFixed()}))};
 const realized=group(trades,x=>x.currency),dividends=group(divRows,x=>x.currency);
 const months=new Map();for(const x of divRows){const key=x.day.slice(0,7)+'|'+x.currency;months.set(key,(months.get(key)||decimal('0')).plus(decimal(x.net_amount)))}
 const monthly_dividends=[...months].map(([key,v])=>({month:key.split('|')[0],currency:key.split('|')[1],net:v.toFixed()})).sort((a,b)=>b.month.localeCompare(a.month)).slice(0,120);
 return json({realized,dividends,monthly_dividends});
}
if(p==='/api/flows'&&m==='GET')return json(await rows(env.DB,'SELECT * FROM flows ORDER BY day DESC'));
if(p==='/api/fund-changes'&&m==='GET')return json(await rows(env.DB,'SELECT * FROM fund_changes ORDER BY day DESC,created_at DESC LIMIT 3000'));
if(p==='/api/flows'&&m==='POST'){
 const x=await req.json();if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(x.day)||Number.isNaN(Date.parse(x.day+'T00:00:00Z')))throw Error('无效日期');
 const id=crypto.randomUUID(),amount=decimal(x.amount).toFixed(),note=String(x.note||'').slice(0,200),created=new Date().toISOString();
 await env.DB.batch([
  env.DB.prepare('INSERT INTO flows VALUES(?,?,?,?)').bind(id,x.day,amount,note),
  fundChangeStatement(env,{day:x.day,created_at:created,action:'录入',category:'外部资金流',entity_id:id,entity_name:'外部资金流',currency:'CNY',amount_after:amount,amount_delta:amount,description:note||'手动登记外部入金/出金',reference_id:id})
 ]);
 return json({ok:true,id},201)
}
if(p.startsWith('/api/flows/')&&m==='DELETE'){
 const id=p.split('/').pop(),x=await env.DB.prepare('SELECT * FROM flows WHERE id=?').bind(id).first();if(!x)throw Error('资金流水不存在');
 await env.DB.batch([
  fundChangeStatement(env,{day:day(),action:'删除',category:'外部资金流',entity_id:id,entity_name:'外部资金流',currency:'CNY',amount_before:x.amount,amount_after:'0',amount_delta:decimal(x.amount).negated().toFixed(),description:'删除外部资金流记录；原记录日期 '+x.day+'；'+x.note,reference_id:id}),
  env.DB.prepare('DELETE FROM flows WHERE id=?').bind(id)
 ]);
 return json({ok:true});
}
if(p==='/api/settings'&&m==='GET'){const y=u.searchParams.get('year')||day().slice(0,4);const configured=await rows(env.DB,"SELECT key,value FROM settings WHERE key LIKE 'year_start:%' ORDER BY key DESC");return json({...await annualBaseline(env,y),configured:configured.map(x=>({year:x.key.slice(11),year_start:x.value}))})}
if(p==='/api/settings'&&m==='POST'){const x=await req.json(),y=String(x.year||day().slice(0,4));await annualBaseline(env,y);const key='year_start:'+y,raw=String(x.year_start??'').trim();if(!raw)await env.DB.prepare('DELETE FROM settings WHERE key=?').bind(key).run();else {const value=decimal(raw);await env.DB.prepare("INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(key,value.toFixed()).run()}return json({ok:true,...await annualBaseline(env,y)})}
if(p==='/api/export'&&m==='GET'){const out={};for(const t of ['assets','quotes','source_quotes','market_source_configs','market_logs','snapshots','flows','trades','dividends','cash_transfers','dividend_events','fund_changes','margin_accounts','margin_transactions','market_holidays','settings','deleted_snapshots'])out[t]=await rows(env.DB,'SELECT * FROM '+t);return json(out)}
return json({error:'不存在'},404)}catch(e){return json({error:String(e.message).slice(0,250)},400)}},async scheduled(event,env,ctx){ctx.waitUntil((async()=>{if(event.cron==='50 15 * * *'){const r=await dailyCapture(env);if(!r.ok)console.error('daily capture:',r.error)}else await update(env);await env.DB.prepare('DELETE FROM market_logs WHERE id NOT IN (SELECT id FROM market_logs ORDER BY id DESC LIMIT 2000)').run()})())}};
