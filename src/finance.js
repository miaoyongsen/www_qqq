import Decimal from 'decimal.js';
Decimal.set({precision:40,rounding:Decimal.ROUND_HALF_UP});
export function decimal(v){if(typeof v!=='string'||!(/^-?\d+(\.\d+)?$/).test(v)||v.length>80)throw Error('无效十进制数');return new Decimal(v)}
export function value(quantity,price,rate='1'){return decimal(quantity).times(decimal(price)).times(decimal(rate))}
export function total(values){return values.reduce((a,b)=>a.plus(b),new Decimal(0))}
export function pnl(current,previous,flows=[]){return decimal(current).minus(decimal(previous)).minus(total(flows.map(decimal)))}
export function money(v){return v.toFixed(4)}
