import {decimal,total,money} from './finance.js';

const epoch=day=>Date.parse(day+'T00:00:00Z');
const years=(from,to)=>(epoch(to)-epoch(from))/86400000/365;
const npv=(rate,flows)=>flows.reduce((sum,x)=>sum+x.amount/Math.pow(1+rate,years(flows[0].day,x.day)),0);

export function modifiedDietz(beginning,ending,flows,startDay,endDay){
  const start=decimal(String(beginning)),finish=decimal(String(ending));
  const days=Math.max(1,(epoch(endDay)-epoch(startDay))/86400000);
  const netFlows=total(flows.map(x=>decimal(String(x.amount))));
  const weighted=total(flows.map(x=>decimal(String(x.amount)).times(String(Math.max(0,Math.min(1,(epoch(endDay)-epoch(x.day))/86400000/days))))));
  const denominator=start.plus(weighted);
  if(denominator.lte(0))return null;
  return finish.minus(start).minus(netFlows).div(denominator).times(100).toDecimalPlaces(4).toFixed(4);
}

export function xirr(beginning,ending,flows,startDay,endDay){
  if(epoch(endDay)<=epoch(startDay))return null;
  const series=[{day:startDay,amount:-Number(beginning)},...flows.map(x=>({day:x.day,amount:-Number(x.amount)})),{day:endDay,amount:Number(ending)}].filter(x=>Number.isFinite(x.amount)).sort((a,b)=>epoch(a.day)-epoch(b.day));
  if(!series.some(x=>x.amount<0)||!series.some(x=>x.amount>0))return null;
  const value=rate=>series.reduce((sum,x)=>sum+x.amount/Math.pow(1+rate,years(series[0].day,x.day)),0);
  let low=-0.9999,high=1,fl=value(low),fh=value(high);
  while(fl*fh>0&&high<100000){high=high*2+1;fh=value(high);}
  if(!Number.isFinite(fl)||!Number.isFinite(fh)||fl*fh>0)return null;
  for(let i=0;i<160;i++){const mid=(low+high)/2,fm=value(mid);if(Math.abs(fm)<1e-8){low=high=mid;break;}if(fl*fm<=0){high=mid;fh=fm}else{low=mid;fl=fm}}
  return (((low+high)/2)*100).toFixed(4);
}
