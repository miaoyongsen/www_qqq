import {decimal} from './finance.js';

export function validateTrade(input, currentQuantity, averageCost) {
  const side=String(input.side||'').toUpperCase();
  if(!['BUY','SELL'].includes(side)) throw Error('交易方向必须为买入或卖出');
  const quantity=decimal(String(input.quantity));
  const price=decimal(String(input.price));
  const fee=decimal(String(input.fee??'0'));
  if(quantity.lte(0)||price.lte(0)||fee.lt(0)) throw Error('数量和成交价必须大于0，手续费不能为负');
  const held=decimal(String(currentQuantity));
  const cost=decimal(String(averageCost));
  if(side==='SELL'&&quantity.gt(held)) throw Error('卖出数量超过当前持仓');
  let nextQuantity, nextCost, realized;
  if(side==='BUY') {
    nextQuantity=held.plus(quantity);
    nextCost=held.times(cost).plus(quantity.times(price)).plus(fee).div(nextQuantity);
    realized=new (cost.constructor)(0);
  } else {
    nextQuantity=held.minus(quantity);
    nextCost=nextQuantity.isZero()?new (cost.constructor)(0):cost;
    realized=price.minus(cost).times(quantity).minus(fee);
  }
  return {side,quantity:quantity.toFixed(),price:price.toFixed(),fee:fee.toFixed(),nextQuantity:nextQuantity.toFixed(),nextCost:nextCost.toFixed(),realized:realized.toFixed()};
}

export function validateDividend(input) {
  const gross=decimal(String(input.gross_amount));
  const tax=decimal(String(input.tax_amount??'0'));
  if(gross.lte(0)||tax.lt(0)||tax.gt(gross)) throw Error('分红金额必须大于0，税费不能超过税前分红');
  return {gross:gross.toFixed(),tax:tax.toFixed(),net:gross.minus(tax).toFixed()};
}

export function cashForTrade(quantity, price, fee, side, balance) {
  const q=decimal(String(quantity)),p=decimal(String(price)),f=decimal(String(fee)),b=decimal(String(balance));
  if(q.lte(0)||p.lte(0)||f.lt(0)||!['BUY','SELL'].includes(side)) throw Error('交易现金参数无效');
  const gross=q.times(p),change=side==='BUY'?gross.plus(f).negated():gross.minus(f),next=b.plus(change);
  if(next.lt(0)) throw Error('现金余额不足');
  return {change:change.toFixed(),balance:next.toFixed()};
}
export function cashForDividend(netAmount, balance) {
  const net=decimal(String(netAmount)),b=decimal(String(balance));
  if(net.lt(0)) throw Error('分红净额不能为负');
  return {change:net.toFixed(),balance:b.plus(net).toFixed()};
}
export function cashTransfer(amount, fee, fromBalance, toBalance) {
  const a=decimal(String(amount)),f=decimal(String(fee)),from=decimal(String(fromBalance)),to=decimal(String(toBalance));
  if(a.lte(0)||f.lt(0)||from.lt(a.plus(f))) throw Error('划转金额无效或转出余额不足');
  return {from:from.minus(a).minus(f).toFixed(),to:to.plus(a).toFixed()};
}

export function marginBuySettlement(quantity, price, fee, cashBalance, loanBalance) {
  const q=decimal(String(quantity)),p=decimal(String(price)),f=decimal(String(fee));
  const cash=decimal(String(cashBalance)),loan=decimal(String(loanBalance));
  if(q.lte(0)||p.lte(0)||f.lt(0)||cash.lt(0)||loan.lt(0)) throw Error('融资买入参数无效');
  const total=q.times(p).plus(f),cashUsed=total.lt(cash)?total:cash;
  const borrow=total.minus(cashUsed),nextCash=cash.minus(cashUsed),nextLoan=loan.plus(borrow);
  return {cashChange:nextCash.minus(cash).toFixed(),cashBalance:nextCash.toFixed(),loanChange:borrow.toFixed(),loanBalance:nextLoan.toFixed()};
}

export function marginSellSettlement(quantity, price, fee, cashBalance, loanBalance) {
  const q=decimal(String(quantity)),p=decimal(String(price)),f=decimal(String(fee));
  const cash=decimal(String(cashBalance)),loan=decimal(String(loanBalance));
  if(q.lte(0)||p.lte(0)||f.lt(0)||cash.lt(0)||loan.lt(0)) throw Error('融资卖出参数无效');
  const proceeds=q.times(p).minus(f);
  if(proceeds.gte(0)) {
    const repay=proceeds.lt(loan)?proceeds:loan;
    const cashRemainder=proceeds.minus(repay);
    return {cashChange:cashRemainder.toFixed(),cashBalance:cash.plus(cashRemainder).toFixed(),loanChange:repay.negated().toFixed(),loanBalance:loan.minus(repay).toFixed()};
  }
  const borrow=proceeds.negated();
  return {cashChange:'0',cashBalance:cash.toFixed(),loanChange:borrow.toFixed(),loanBalance:loan.plus(borrow).toFixed()};
}
