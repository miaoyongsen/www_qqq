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

export function positionEquity(marketValue, costBasis, financingAmount='0') {
  const market=decimal(String(marketValue));
  const cost=decimal(String(costBasis));
  const financing=decimal(String(financingAmount));
  if(financing.lt(0)) throw Error('融资金额不能为负');
  const netValue=market.minus(financing);
  const ownCapital=cost.minus(financing);
  const profit=market.minus(cost);
  const returnPct=ownCapital.gt(0)?profit.div(ownCapital).times(100).toFixed(2):null;
  return {netValue:netValue.toFixed(),ownCapital:ownCapital.toFixed(),profit:profit.toFixed(),returnPct};
}
