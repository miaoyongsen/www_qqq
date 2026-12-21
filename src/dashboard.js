// Public market dashboard watches. They never become portfolio assets.
export const DASHBOARD_WATCH = [
  {market:'FX',symbol:'USD',currency:'CNY',label:'美元 / 人民币',unit:'CNY / USD',color:'#6478ef',icon:'$'},
  {market:'US',symbol:'QQQM',currency:'USD',label:'纳斯达克 100 ETF',unit:'USD',color:'#8d6ae7',icon:'Q'},
  {market:'CRYPTO',symbol:'BTC',currency:'USD',label:'比特币 BTC',unit:'USD',color:'#e7a13d',icon:'₿'},
  {market:'GOLD',symbol:'AU9999',currency:'CNY',label:'黄金 Au99.99',unit:'CNY / 克',color:'#cba24c',icon:'Au'}
];
const validMarkets=new Set(['CN','HK','US','CRYPTO','GOLD','FUND']);
const key=x=>x.market+':'+x.symbol;
export function watchKey(x) {
  if(!x)return null;
  const symbol=x.market==='US'?String(x.symbol||'').replace(/\.US$/i,'').toUpperCase():String(x.symbol||'').toUpperCase();
  const watch=DASHBOARD_WATCH.find(w=>w.market===x.market&&w.symbol===symbol&&w.currency===x.currency);
  return watch?key(watch):null;
}
export function buildRefreshWork(assets) {
  const work=new Map();
  for(const x of assets.filter(x=>validMarkets.has(x.market)))work.set(key(x),{market:x.market,symbol:x.symbol,currency:x.currency,required:true});
  for(const currency of new Set(assets.map(x=>x.currency).filter(x=>x&&x!=='CNY'))) {
    const x={market:'FX',symbol:currency,currency:'CNY',required:true};work.set(key(x),x);
  }
  for(const w of DASHBOARD_WATCH)if(![...work.values()].some(x=>watchKey(x)===key(w))) {
    const {market,symbol,currency}=w;work.set(key(w),{market,symbol,currency,required:false});
  }
  return [...work.values()];
}
export function selectRefreshBatch(work,cursor,all=false,preferWatch=false) {
  if(all)return {batch:work,next:0};
  const selected=preferWatch?DASHBOARD_WATCH.map(w=>work.find(x=>watchKey(x)===key(w))).filter(Boolean):[];
  const pool=work.filter(x=>!selected.includes(x));
  const length=pool.length,start=length?Math.max(0,Math.trunc(Number(cursor)||0))%length:0;
  const n=Math.min(length,6-selected.length);
  return {batch:[...selected,...[...pool.slice(start),...pool.slice(0,start)].slice(0,n)],next:length?(start+n)%length:0};
}
export function beijingQuoteDay(value) {
  const ts=Date.parse(value);
  return Number.isFinite(ts)?new Date(ts+28800000).toISOString().slice(0,10):null;
}
export function dayOffset(day,delta) {
  return new Date(Date.parse(day+'T00:00:00Z')+delta*86400000).toISOString().slice(0,10);
}
const numeric=value=>value!==null&&value!==undefined&&String(value).trim()!==''&&Number.isFinite(Number(value));
export function buildDashboard(snapshots,storedQuotes,history,today,asOf) {
  const from=dayOffset(today,-89);
  const latest=new Map(),series=new Map(DASHBOARD_WATCH.map(w=>[key(w),new Map()]));
  function add(q,current=false) {
    const k=watchKey(q),date=beijingQuoteDay(q?.quoted_at),ts=Date.parse(q?.quoted_at);
    if(!k||!date||date>today||ts>Date.parse(asOf)+60000||!numeric(q.price)||Number(q.price)<=0)return;
    const item={day:date,price:String(q.price),quoted_at:q.quoted_at,fetched_at:q.fetched_at??null,source:q.source??null,quality:q.quality??null,previous_close:q.previous_close??null};
    if(current&&(!latest.has(k)||ts>=Date.parse(latest.get(k).quoted_at)))latest.set(k,item);
    if(date<from)return;
    const points=series.get(k),prev=points.get(date);
    if(!prev||ts>=Date.parse(prev.quoted_at))points.set(date,item);
  }
  // Recover genuine historical quote observations from already saved snapshots.
  // A stale quote repeated in later snapshots remains on its actual quote date.
  for(const s of snapshots) {
    let details=s.details;
    if(typeof details==='string'){try{details=JSON.parse(details)}catch{details=[]}}
    if(!Array.isArray(details))continue;
    for(const asset of details){add(asset?.quote);add(asset?.fx);}
  }
  for(const q of history)add(q);
  for(const q of storedQuotes)add(q,true);
  return {today,as_of:asOf,snapshots:snapshots.filter(s=>s.day>=from&&s.day<=today).map(s=>({day:s.day,total:s.total,daily_pnl:s.daily_pnl})).sort((a,b)=>a.day.localeCompare(b.day)),
    markets:DASHBOARD_WATCH.map(w=>{
      const k=key(w),quote=latest.get(k)??null,points=[...series.get(k).values()].sort((a,b)=>a.day.localeCompare(b.day));
      return {...w,key:k,quote,history:points.map(({day,price})=>({day,price})),previous:quote?points.filter(p=>p.day<quote.day).at(-1)??null:null};
    })};
}
// Geometry is for visualization only; calculations and recorded money stay decimal strings.
export function chartGeometry(points,field,from,to,{width=640,height=190,left=12,right=12,top=12,bottom=14,zero=false}={}) {
  const start=Date.parse(from+'T00:00:00Z'),end=Date.parse(to+'T00:00:00Z');
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<start)return {points:[],line:'',area:'',min:0,max:0,zeroY:height-bottom,barWidth:0};
  const valid=points.filter(p=>p.day>=from&&p.day<=to&&numeric(p[field])&&Number.isFinite(Date.parse(p.day+'T00:00:00Z'))).map(p=>({day:p.day,value:Number(p[field])})).sort((a,b)=>a.day.localeCompare(b.day));
  if(!valid.length)return {points:[],line:'',area:'',min:0,max:0,zeroY:height-bottom,barWidth:0};
  let min=Math.min(...valid.map(p=>p.value)),max=Math.max(...valid.map(p=>p.value));
  if(zero){min=Math.min(0,min);max=Math.max(0,max);}
  if(min===max){const pad=Math.max(Math.abs(min)*.015,zero?1:.0001);min-=pad;max+=pad;}
  else{const pad=(max-min)*.1;min-=pad;max+=pad;}
  const span=Math.max(86400000,end-start),plotWidth=width-left-right,plotHeight=height-top-bottom;
  const y=v=>top+(max-v)/(max-min)*plotHeight;
  const mapped=valid.map(p=>({...p,x:left+(Date.parse(p.day+'T00:00:00Z')-start)/span*plotWidth,y:y(p.value)}));
  const line=mapped.map(p=>p.x.toFixed(2)+','+p.y.toFixed(2)).join(' ');
  const floor=height-bottom;
  return {points:mapped,line,area:mapped.length>1?mapped[0].x+','+floor+' '+line+' '+mapped.at(-1).x+','+floor:'',min,max,zeroY:y(0),barWidth:Math.min(22,Math.max(2,plotWidth/(span/86400000+1)*.65))};
}
