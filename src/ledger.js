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
    nextCost=held.isZero()?price:held.times(cost).plus(quantity.times(price)).plus(fee).div(nextQuantity);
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
