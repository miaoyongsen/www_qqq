import {decimal} from './finance.js';

const validDate=value=>{
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const time=Date.parse(value+'T00:00:00Z');
  return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value;
};
const daysBetween=(start,end)=>Math.round((Date.parse(end+'T00:00:00Z')-Date.parse(start+'T00:00:00Z'))/86400000);

export function calculateDeposit(principal,annualRate,startDate,endDate,asOfDate){
  const p=decimal(String(principal)),rate=decimal(String(annualRate));
  if(p.lt(0))throw Error('存款本金不能为负');
  if(rate.lt(0)||rate.gt(100))throw Error('年化利率必须在 0 到 100 之间');
  if(!validDate(startDate)||!validDate(endDate)||!validDate(asOfDate)||endDate<=startDate)throw Error('银行存款起止日期无效，到期日期必须晚于存入日期');
  const termDays=daysBetween(startDate,endDate);
  const elapsedDays=Math.max(0,Math.min(daysBetween(startDate,asOfDate),termDays));
  const interestPerDay=p.times(rate).div('36500');
  const accruedInterest=interestPerDay.times(elapsedDays);
  const maturityInterest=interestPerDay.times(termDays);
  const dailyInterest=asOfDate>startDate&&asOfDate<=endDate?interestPerDay:decimal('0');
  return {
    term_days:termDays,
    accrued_days:elapsedDays,
    accrued_interest:accruedInterest.toFixed(),
    current_value:p.plus(accruedInterest).toFixed(),
    maturity_interest:maturityInterest.toFixed(),
    maturity_amount:p.plus(maturityInterest).toFixed(),
    daily_interest:dailyInterest.toFixed()
  };
}
