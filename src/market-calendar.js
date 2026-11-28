const zones={CN:'Asia/Shanghai',HK:'Asia/Hong_Kong',US:'America/New_York'};
function parts(value,zone){
 const f=new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const p=Object.fromEntries(f.formatToParts(new Date(value)).map(x=>[x.type,x.value]));
 return {weekday:p.weekday,hour:Number(p.hour),minute:Number(p.minute),time:p.hour+':'+p.minute};
}
const minutes=p=>p.hour*60+p.minute;
export function marketClock(market,now=Date.now()){
 if(market==='FX')return {market,timezone:'UTC',state:'daily_reference',label:'每日参考汇率',local_time:new Date(now).toISOString(),calendar_note:'工作日参考汇率；不是实时外汇报价'};
 const zone=zones[market];if(!zone)throw Error('不支持的市场');
 const p=parts(now,zone),n=minutes(p),weekend=p.weekday==='Sat'||p.weekday==='Sun';
 let state='closed',label='常规时段外';
 if(weekend){state='weekend';label='周末休市'}
 else if(market==='CN'){
  if(n>=570&&n<690){state='regular';label='连续竞价'}
  else if(n>=780&&n<=900){state='regular';label='连续竞价'}
  else if(n>=690&&n<780){state='lunch_break';label='午间休市'}
 }else if(market==='HK'){
  if(n>=570&&n<720||n>=780&&n<=960){state='regular';label='持续交易'}
  else if(n>=720&&n<780){state='lunch_break';label='午间休市'}
 }else if(market==='US'){
  if(n>=240&&n<570){state='pre_market';label='盘前交易时段'}
  else if(n>=570&&n<960){state='regular';label='正常交易时段'}
  else if(n>=960&&n<1200){state='after_hours';label='盘后交易时段'}
 }
 return {market,timezone:zone,state,label,local_time:p.time,weekday:p.weekday,calendar_note:'按常规周一至周五时段推断；未接入交易所节假日、临时休市及个股停牌日历'};
}
export function quoteSession(market,quotedAt){
 if(market==='FX')return 'daily_reference';
 const c=marketClock(market,Date.parse(quotedAt));
 return c.state==='regular'?'regular_market':c.state==='pre_market'?'pre_market':c.state==='after_hours'?'after_hours':c.state==='lunch_break'?'lunch_break':'outside_session';
}
