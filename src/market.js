import {decimal} from './finance.js';
import {quoteSession} from './market-calendar.js';
const stamp=()=>new Date().toISOString();
const adapters=new Set(['tencent','eastmoney','yahoo','alpaca','frankfurter','sina','stooq','coinbase','kraken','coinpaprika','coingecko','binance_public','okx_public','fund_nav']);
const markets=new Set(['CN','HK','US','FX','CRYPTO','GOLD','FUND']);
const blockedHost=h=>h==='localhost'||h.endsWith('.localhost')||h.endsWith('.local')||h.startsWith('[')||/^127\./.test(h)||/^10\./.test(h)||/^192\.168\./.test(h)||/^169\.254\./.test(h)||/^172\.(1[6-9]|2\d|3[01])\./.test(h)||h==='0.0.0.0';
export function validateSourceConfig(x){
 const id=String(x.id||'').trim(),name=String(x.name||'').trim(),market=String(x.market||''),adapter=String(x.adapter||''),url_template=String(x.url_template||'').trim(),priority=Number(x.priority);
 if(!/^[a-z0-9_-]{2,60}$/.test(id)||!name||name.length>60||!markets.has(market)||!adapters.has(adapter))throw Error('数据源名称、市场或适配类型无效');
 if(!url_template||url_template.length>600||/[\r\n]/.test(url_template))throw Error('接口地址无效');
 const sample=url_template.replaceAll('{symbol}','SH600900').replaceAll('{sina_symbol}','sh600900').replaceAll('{yahoo_symbol}','600900.SS').replaceAll('{secid}','1.600900').replaceAll('{market}','CN').replaceAll('{currency}','CNY');
 if(/[{}]/.test(sample))throw Error('接口地址包含不支持的变量');
 let u;try{u=new URL(sample)}catch{throw Error('接口地址格式不正确')}
 if(u.protocol!=='https:'||u.username||u.password||blockedHost(u.hostname))throw Error('仅允许公网 HTTPS 接口，不允许本机、内网或带账号密码的地址');
 if(!Number.isInteger(priority)||priority<1||priority>999)throw Error('优先级必须为 1 到 999');
 if(adapter==='alpaca'&&u.hostname!=='data.alpaca.markets')throw Error('Alpaca 数据源只能使用官方 data.alpaca.markets 域名，避免 API 密钥泄露');
 if(['coinbase','kraken','coinpaprika','coingecko','binance_public'].includes(adapter)&&market!=='CRYPTO')throw Error('数字货币适配器仅支持数字货币');
 if(adapter==='fund_nav'&&market!=='FUND')throw Error('基金净值适配器仅支持场外基金');
 if(adapter==='stooq'&&market!=='US')throw Error('Stooq 适配器仅支持美股');
 if(adapter==='sina'&&!['CN','US'].includes(market))throw Error('新浪适配器仅支持 A 股和美股');
 if(adapter==='frankfurter'&&market!=='FX')throw Error('Frankfurter 适配器仅支持汇率');
 if(adapter==='alpaca'&&market!=='US')throw Error('Alpaca 适配器仅支持美股');
 return {id,name,market,adapter,url_template,enabled:x.enabled===false||x.enabled===0?0:1,priority};
}
async function get(url,headers={}){
 const r=await fetch(url,{signal:AbortSignal.timeout(9000),headers:{'User-Agent':'Mozilla/5.0',...headers}});
 if(!r.ok)throw Error('HTTP '+r.status);
 return r;
}
function make(a,price,time,source,quality=null,previousClose=null){
 const p=String(price);if(!decimal(p).gt(0))throw Error('无效价格');
 const t=new Date(time);if(!Number.isFinite(+t)||+t>Date.now()+60000)throw Error('无效行情时间');
 return {market:a.market,symbol:a.symbol,currency:a.currency,price:p,previous_close:Number.isFinite(Number(previousClose))&&Number(previousClose)>0?decimal(String(previousClose)).toFixed():null,quoted_at:t.toISOString(),fetched_at:stamp(),source,quality:quality||quoteSession(a.market,t.toISOString())};
}
export function symbols(a){
 const raw=String(a.symbol||'').trim().toUpperCase();
 const s=a.market==='US'?raw.replace(/\.US$/,''):raw;
 let tencent=s,sina=s,yahoo=s,secid='';
 if(a.market==='CN'){
  if(!/^(SH|SZ|BJ)\d{6}$/.test(s))throw Error('A股代码格式错误');
  tencent=s.toLowerCase();sina=s.toLowerCase();yahoo=s.slice(2)+(s.startsWith('SH')?'.SS':s.startsWith('SZ')?'.SZ':'.BJ');
  secid=(s.startsWith('SH')?'1':s.startsWith('BJ')?'0':'0')+'.'+s.slice(2);
 }else if(a.market==='HK'){
  if(!/^\d{5}$/.test(s))throw Error('港股代码格式错误');
  tencent='hk'+s;sina='rt_hk'+s;yahoo=s.replace(/^0/,'')+'.HK';secid='116.'+s;
 }else if(a.market==='US'){
  if(!/^[A-Z0-9.=^-]{1,20}$/.test(s))throw Error('美股/数字货币/商品代码格式错误');
  sina='gb_'+s.toLowerCase();secid='105.'+s;
 }else if(a.market==='FUND'){
 if(!/^\d{6}$/.test(s))throw Error('基金代码必须为六位数字');
 }else if(a.market==='GOLD'){
 if(s!=='AU9999')throw Error('黄金仅支持 AU9999 现货基准');secid='118.AU9999';
 }else if(a.market==='CRYPTO'){
  if(!/^[A-Z0-9]{2,12}$/.test(s))throw Error('数字货币代码错误');
 }else if(a.market==='FX'){
  if(!/^[A-Z]{3}$/.test(s))throw Error('汇率币种代码错误');
 }
 return {symbol:tencent,sina_symbol:sina,yahoo_symbol:yahoo,secid,market:a.market,currency:a.currency};
}
function endpoint(config,a){
 const vars=symbols(a);let out=config.url_template;
 if(a.market==='US'&&config.adapter==='tencent')vars.symbol='us'+vars.yahoo_symbol;
 for(const [k,v] of Object.entries(vars))out=out.replaceAll('{'+k+'}',encodeURIComponent(v));
 if(/\{[a-z_]+\}/i.test(out))throw Error('接口地址包含未识别变量');
 const u=new URL(out);
 if(u.protocol!=='https:'||blockedHost(u.hostname))throw Error('接口地址不安全');
 if(config.adapter==='alpaca'&&u.hostname!=='data.alpaca.markets')throw Error('Alpaca 数据源只能使用官方域名');
 return u.toString();
}
// Sina field 3 is Beijing time; extended quote field 24 is US Eastern time.
function easternTime(raw){
 const m=String(raw||'').match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})(?::(\d{2}))?$/);
 if(!m)return null;
 const target=Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5],+(m[6]||0));
 const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 for(const hours of [4,5]){
  const candidate=target+hours*3600000,p=Object.fromEntries(fmt.formatToParts(new Date(candidate)).map(x=>[x.type,x.value]));
  if(Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second)===target)return candidate;
 }
 return null;
}
export function parseSinaUS(a,f,name){
 const candidates=[];
 const regular=String(f[3]||'').trim().match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}(?::\d{2})?)$/);
 if(regular&&Number(f[1])>0)candidates.push({price:f[1],time:Date.parse(regular[1]+'T'+regular[2]+'+08:00')});
 const extended=easternTime(f[24]);
 if(extended!==null&&Number(f[21])>0&&['pre_market','after_hours'].includes(quoteSession('US',new Date(extended).toISOString())))candidates.push({price:f[21],time:extended});
 const valid=candidates.filter(x=>Number.isFinite(x.time)&&x.time<=Date.now()+60000).sort((x,y)=>y.time-x.time);
 if(!valid.length)throw Error('新浪美股没有有效价格及完整日期时间');
 return make(a,valid[0].price,valid[0].time,name,null,f[26]);
}
async function parse(config,a,env){
 const adapter=config.adapter;
 const ids={BTC:['btc-bitcoin','bitcoin'],ETH:['eth-ethereum','ethereum'],SOL:['sol-solana','solana'],XRP:['xrp-xrp','ripple'],DOGE:['doge-dogecoin','dogecoin']};
 if(['coinpaprika','coingecko'].includes(adapter)){
  const ticker=String(a.symbol).toUpperCase(),id=ids[ticker]?.[adapter==='coinpaprika'?0:1];if(!id)throw Error('该聚合源暂未配置此币种的唯一 ID');
  const url=endpoint({...config,url_template:config.url_template.replaceAll('{symbol}',id)},a),j=await (await get(url)).json();
  if(adapter==='coinpaprika'){if(j.id!==id||j.symbol!==ticker||!j.last_updated)throw Error('CoinPaprika 币种或时间不匹配');return make(a,j.quotes?.USD?.price,j.last_updated,config.name,'continuous');}
  const q=j[id];if(!q?.last_updated_at)throw Error('CoinGecko 缺少报价时间');return make(a,q.usd,q.last_updated_at*1000,config.name,'continuous');
 }
 const url=endpoint(config,a);
 if(adapter==='fund_nav'){
 const j=await (await get(url,{Referer:'https://fund.eastmoney.com/'})).json();
 const q=j?.Data?.LSJZList?.[0];
 if(!q||!/^\d{4}-\d{2}-\d{2}$/.test(q.FSRQ||'')||!Number.isFinite(Number(q.DWJZ))||Number(q.DWJZ)<=0)throw Error('基金未返回有效单位净值');
 return make(a,q.DWJZ,q.FSRQ+'T00:00:00+08:00',config.name,'daily_nav',j.Data.LSJZList[1]?.DWJZ);
 }
 if(adapter==='okx_public'){
 const j=await (await get(url)).json(),q=j.data?.[0];
 if(j.code!=='0'||q?.instType!=='SPOT'||q.instId!==symbols(a).symbol+'-USDT')throw Error('OKX 现货交易对或响应无效');
 const ts=Number(q.ts);if(!Number.isFinite(ts)||ts<=0||Date.now()-ts>3600000)throw Error('OKX 报价时间无效或超过1小时');
 return make(a,q.last,ts,config.name,'usdt_usd_estimate');
 }
 if(adapter==='binance_public'){
 const j=await (await get(url)).json();
 if(j.symbol!==symbols(a).symbol+'USDT'||!Number.isFinite(j.closeTime)||j.closeTime<=0)throw Error('Binance 交易对或统计时间无效');
 if(Date.now()-j.closeTime>3600000)throw Error('Binance 报价统计时间超过1小时，请检查缓存及服务器时间');
 return make(a,j.lastPrice,j.closeTime,config.name,'usdt_usd_estimate');
 }
 if(adapter==='coinbase'){
 const j=await (await get(url)).json();
 return make(a,j.price,j.time,config.name,'continuous');
 }
 if(adapter==='kraken'){
 const j=await (await get(url)).json();
 if(j.error?.length)throw Error(j.error.join('; '));
 const trades=Object.entries(j.result||{}).find(([k,v])=>k!=='last'&&Array.isArray(v))?.[1];
 const last=trades?.at(-1);
 if(!last)throw Error('Kraken 无成交数据');
 return make(a,last[0],Number(last[2])*1000,config.name,'continuous');
 }
 if(adapter==='tencent'){
  const raw=await (await get(url)).text(),m=raw.match(/="([^"]+)"/);if(!m)throw Error('腾讯接口未返回行情');
  const f=m[1].split('~'),t=f[30];if(a.market==='US'&&f[35]&&f[35]!=='USD')throw Error('腾讯美股币种不匹配');if(!/^\d{14}$/.test(t))throw Error('腾讯接口缺少实际行情时间');
  return make(a,f[3],t.slice(0,4)+'-'+t.slice(4,6)+'-'+t.slice(6,8)+'T'+t.slice(8,10)+':'+t.slice(10,12)+':'+t.slice(12,14)+'+08:00',config.name,null,f[4]);
 }
 if(adapter==='eastmoney'){
  const j=await (await get(url)).json(),d=j.data;if(a.market==='GOLD'&&String(d?.f57||'').toUpperCase()!=='AU9999')throw Error('黄金品种不匹配');if(!d||!Number.isInteger(d.f59)||!d.f86)throw Error('东方财富接口缺少报价精度或时间');
  return make(a,decimal(String(d.f43)).div(decimal('10').pow(d.f59)).toFixed(),d.f86*1000,config.name,null,d.f60?decimal(String(d.f60)).div(decimal('10').pow(d.f59)).toFixed():null);
 }
 if(adapter==='yahoo'){
  const j=await (await get(url)).json(),m=j.chart?.result?.[0]?.meta;if(!m||m.currency!==a.currency)throw Error('Yahoo 币种不匹配或无行情');
  const candidates=[['regularMarketPrice','regularMarketTime'],['preMarketPrice','preMarketTime'],['postMarketPrice','postMarketTime']].map(([priceKey,timeKey])=>({price:m[priceKey],time:m[timeKey]})).filter(x=>Number(x.price)>0&&Number(x.time)>0).sort((x,y)=>Number(y.time)-Number(x.time));
  if(!candidates.length)throw Error('Yahoo 未返回有效报价时间');const latest=candidates[0];
  return make(a,latest.price,latest.time*1000,config.name,null,m.chartPreviousClose??m.previousClose??null);
 }
 if(adapter==='stooq'){
  const raw=await (await get(url)).text(),lines=raw.trim().split(/\r?\n/);
  const h=lines[0]?.split(',').map(x=>x.trim().toLowerCase()),v=lines[1]?.split(',');
  if(!h||!v||!['symbol','date','close'].every(x=>h.includes(x)))throw Error('Stooq 未返回有效 CSV（可能限流或需要密钥）');
  const field=k=>v[h.indexOf(k)]?.trim(),date=field('date'),price=field('close');
  if(field('symbol')?.toUpperCase()!==symbols(a).symbol+'.US'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Number(price))||Number(price)<=0)throw Error('Stooq 无有效报价');
  return make(a,price,date+'T00:00:00Z',config.name,'daily_reference');
 }
 if(adapter==='alpaca'){
  if(!env.ALPACA_KEY||!env.ALPACA_SECRET)throw Error('未配置 Alpaca API Key/Secret');
  const r=await fetch(url,{signal:AbortSignal.timeout(9000),headers:{'APCA-API-KEY-ID':env.ALPACA_KEY,'APCA-API-SECRET-KEY':env.ALPACA_SECRET}});
  if(!r.ok)throw Error('HTTP '+r.status);const j=await r.json();if(!j.trade?.p||!j.trade?.t)throw Error('Alpaca 未返回最新成交');
  return make(a,j.trade.p,j.trade.t,config.name);
 }
 if(adapter==='frankfurter'){
  const j=await (await get(url)).json();if(!j.rates?.CNY)throw Error('汇率接口未返回 CNY 汇率');
  return make(a,j.rates.CNY,j.date+'T00:00:00Z',config.name,'daily_reference');
 }
 if(adapter==='sina'){
  const raw=await (await get(url,{Referer:'https://finance.sina.com.cn/'})).text(),m=raw.match(/="([^"]+)"/);if(!m)throw Error('新浪接口未返回行情');
  const f=m[1].split(',');
  if(a.market==='US')return parseSinaUS(a,f,config.name);
  if(f.length<32||!f[3]||!f[30]||!f[31])throw Error('新浪行情字段不完整');
  return make(a,f[3],f[30]+'T'+f[31]+'+08:00',config.name,null,f[2]);
 }
 throw Error('未知行情适配器');
}
export async function sourceConfigs(db,market){
 const sql="SELECT c.*, (SELECT ok FROM market_logs l WHERE l.market=c.market AND l.source=c.id ORDER BY l.id DESC LIMIT 1) last_ok, (SELECT detail FROM market_logs l WHERE l.market=c.market AND l.source=c.id ORDER BY l.id DESC LIMIT 1) last_detail, (SELECT created_at FROM market_logs l WHERE l.market=c.market AND l.source=c.id ORDER BY l.id DESC LIMIT 1) last_test_at FROM market_source_configs c"+(market?" WHERE c.market=?":"")+" ORDER BY c.market,c.priority,c.name";
 return market?await (await db.prepare(sql).bind(market).all()).results:await (await db.prepare(sql).all()).results;
}
export async function testSource(config,a,env){
 const start=Date.now();try{const quote=await parse(config,a,env);return {ok:true,provider:config.id,name:config.name,ms:Date.now()-start,quote}}
 catch(e){return {ok:false,provider:config.id,name:config.name,ms:Date.now()-start,error:String(e.message)}}
}
export async function probe(a,env,onlyId){
 const configs=await sourceConfigs(env.DB,a.market);
 const chosen=configs.filter(x=>x.enabled&&(onlyId===undefined||x.id===onlyId));
 return Promise.all(chosen.map(async c=>({...(await testSource(c,a,env)),priority:c.priority})));
}
export async function refresh(a,env){
 const configs=(await sourceConfigs(env.DB,a.market)).filter(x=>x.enabled);
 const results=await Promise.all(configs.map(async c=>({config:c,...await testSource(c,a,env)})));
 for(const r of results){
  await env.DB.prepare('INSERT INTO market_logs(market,symbol,source,ok,detail,created_at) VALUES(?,?,?,?,?,?)').bind(a.market,a.symbol,r.config.id,+r.ok,r.ok?'报价 '+r.quote.quoted_at:r.error,stamp()).run();
  if(r.ok){const q=r.quote;await env.DB.prepare('INSERT INTO source_quotes(market,symbol,source_id,source_name,currency,price,quoted_at,fetched_at,quality,previous_close) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(market,symbol,source_id) DO UPDATE SET source_name=excluded.source_name,currency=excluded.currency,price=excluded.price,quoted_at=excluded.quoted_at,fetched_at=excluded.fetched_at,quality=excluded.quality,previous_close=excluded.previous_close WHERE excluded.quoted_at>=source_quotes.quoted_at').bind(q.market,q.symbol,r.config.id,r.config.name,q.currency,q.price,q.quoted_at,q.fetched_at,q.quality,q.previous_close).run()}
 }
 const valid=results.filter(r=>r.ok);
 if(!valid.length)throw Error(results.length?results.map(r=>r.config.name+': '+r.error).join('；'):'该市场没有启用的数据源');
 const latest=Math.max(...valid.map(r=>Date.parse(r.quote.quoted_at))),near=valid.filter(r=>latest-Date.parse(r.quote.quoted_at)<=15*60000).sort((a,b)=>a.config.priority-b.config.priority);
 const selected=near[0]||valid.sort((a,b)=>Date.parse(b.quote.quoted_at)-Date.parse(a.quote.quoted_at))[0];
 const q=selected.quote;
 await env.DB.prepare('INSERT INTO quotes(market,symbol,currency,price,quoted_at,fetched_at,source,quality,previous_close) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(market,symbol) DO UPDATE SET currency=excluded.currency,price=excluded.price,quoted_at=excluded.quoted_at,fetched_at=excluded.fetched_at,source=excluded.source,quality=excluded.quality,previous_close=excluded.previous_close WHERE excluded.quoted_at>=quotes.quoted_at').bind(q.market,q.symbol,q.currency,q.price,q.quoted_at,q.fetched_at,q.source,q.quality,q.previous_close).run();
 return true;
}
