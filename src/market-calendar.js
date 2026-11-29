const zones={CN:'Asia/Shanghai',HK:'Asia/Hong_Kong',US:'America/New_York'};
function parts(value,zone){
 const f=new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'short',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const p=Object.fromEntries(f.formatToParts(new Date(value)).map(x=>[x.type,x.value]));
 return {weekday:p.weekday,year:p.year,month:p.month,day:p.day,hour:Number(p.hour),minute:Number(p.minute),time:p.hour+':'+p.minute,date:p.year+'-'+p.month+'-'+p.day};
}
const minutes=p=>p.hour*60+p.minute;
export function marketClock(market,now=Date.now(),holidays=[]){
 if(market==='FUND')return {market,timezone:'Asia/Shanghai',state:'daily_nav',label:'每日公布净值',local_time:parts(now,'Asia/Shanghai').time,calendar_note:'以基金公布的净值日期为准，QDII可能延迟'};
 if(market==='GOLD')return {market,timezone:'Asia/Shanghai',state:'gold_reference',label:'黄金现货参考',local_time:parts(now,'Asia/Shanghai').time,calendar_note:'以实际报价时间为准，未推断黄金开休市'};
 if(market==='CRYPTO')return {market,timezone:'UTC',state:'continuous',label:'全天交易',local_time:new Date(now).toISOString(),calendar_note:'数字货币全天交易，交易平台可能维护'};
 if(market==='FX')return {market,timezone:'UTC',state:'daily_reference',label:'每日参考汇率',local_time:new Date(now).toISOString(),calendar_note:'工作日参考汇率；不是实时外汇报价'};
 const zone=zones[market];if(!zone)throw Error('不支持的市场');
 const p=parts(now,zone),n=minutes(p),weekend=p.weekday==='Sat'||p.weekday==='Sun',holiday=holidays.find(x=>x.market===market&&x.day===p.date);
 let state='closed',label='常规时段外';
 if(holiday?.kind==='closed'){state='holiday';label='节假日休市'}
 else if(weekend){state='weekend';label='周末休市'}
 else if(market==='CN'){
  if(n>=570&&n<690){state='regular';label='连续竞价'}
  else if(n>=780&&n<=900){state='regular';label='连续竞价'}
  else if(n>=690&&n<780){state='lunch_break';label='午间休市'}
 }else if(market==='HK'){
  if(n>=570&&n<720||n>=780&&n<=960){state='regular';label='持续交易'}
  else if(n>=720&&n<780){state='lunch_break';label='午间休市'}
 }else if(market==='US'){
  const close=holiday?.kind==='early_close'?Number(holiday.close_minute):960;
  if(n>=240&&n<570){state='pre_market';label='盘前交易时段'}
  else if(n>=570&&n<close){state='regular';label='正常交易时段'}
  else if(holiday?.kind==='early_close'&&n>=close){state='early_close';label='提前收市'}
  else if(n>=960&&n<1200){state='after_hours';label='盘后交易时段'}
 }
 if(holiday?.kind==='early_close'&&market!=='US'&&n>=Number(holiday.close_minute)){state='early_close';label='提前收市'}
 return {market,timezone:zone,state,label,local_time:p.time,weekday:p.weekday,local_date:p.date,holiday_name:holiday?.name||null,calendar_note:'仅识别交易日历中已维护的节假日/提前收市记录；未维护年份、临时休市及个股停牌仍需核验'};
}
export function quoteSession(market,quotedAt,holidays=[]){
 if(market==='FUND')return 'daily_nav';
 if(market==='GOLD')return 'gold_reference';
 if(market==='CRYPTO')return 'continuous';
 if(market==='FX')return 'daily_reference';
 const c=marketClock(market,Date.parse(quotedAt),holidays);
 return c.state==='holiday'||c.state==='weekend'?'outside_session':c.state==='early_close'?'early_close':c.state==='regular'?'regular_market':c.state==='pre_market'?'pre_market':c.state==='after_hours'?'after_hours':c.state==='lunch_break'?'lunch_break':'outside_session';
}
