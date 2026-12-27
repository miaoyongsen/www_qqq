<script setup>
import FamilyLedger from "./FamilyLedger.vue";
import { computed, onMounted, onUnmounted, ref } from 'vue';
import Decimal from 'decimal.js';
import {chartGeometry,dayOffset} from '../../src/dashboard.js';

const checkingSession = ref(true);
const inputToken = ref('');
const loggedIn = ref(false);
const loginError = ref('');
const signingIn = ref(false);
const page = ref('资产总览');
const simple = ref(window.matchMedia('(max-width: 760px)').matches);
const hideAmounts = ref(false);
const darkMode = ref(false);
try { darkMode.value = localStorage.getItem('www-qqq-theme') === 'dark'; } catch {}
function applyTheme(){
  document.documentElement.dataset.theme = darkMode.value ? 'dark' : 'light';
}
function toggleTheme(){
  darkMode.value = !darkMode.value;
  applyTheme();
  try { localStorage.setItem('www-qqq-theme', darkMode.value ? 'dark' : 'light'); } catch {}
}
applyTheme();
const loading = ref(false);
const message = ref('');
const data = ref(null);
const dashboardData = ref(null);
const dashboardRange = ref(30);
const assets = ref([]);
const flows = ref([]);
const fundChanges = ref([]);
const fundEntryTab = ref('证券交易');
const snapshots = ref([]);
const trades = ref([]);
const dividends = ref([]);
const dividendEvents = ref([]);
const dividendEventForm = ref({asset_id:'',ex_date:new Date().toISOString().slice(0,10),pay_date:'',per_share:'',note:''});
const transfers = ref([]);
const performance = ref(null);
const performanceOverview = ref(null);
const accounts = ref([]);
const sourceConfigs = ref([]);
const sourceTestResults = ref({});
const allocation = ref(null);
const allocationOpen = ref(false);
const allocationLoading = ref(false);
const returnsData = ref(null);
const returnsCalendar = ref([]);
const calendarMonth = ref(new Date(Date.now()+28800000).toISOString().slice(0,7));
const calendarLoading = ref(false);
const snapshotBusy = ref(false);
const returnsPeriod = ref('ytd');
const transferForm = ref({from_asset_id:'',to_asset_id:'',day:new Date().toISOString().slice(0,10),amount:'',fee:'0',note:''});
const tradeForm = ref({asset_id:'',day:new Date().toISOString().slice(0,10),side:'BUY',quantity:'',price:'',fee:'0',note:''});
const dividendForm = ref({asset_id:'',day:new Date().toISOString().slice(0,10),gross_amount:'',tax_amount:'0',note:''});
const editingId = ref('');
const assetForm = ref({name:'',asset_type:'证券',account:'默认账户',market:'CN',symbol:'',currency:'CNY',quantity:'',cost:'0',manual_price:'1',sector:'未分类',margin_principal:'0',deposit_start_date:new Date(Date.now()+28800000).toISOString().slice(0,10),deposit_end_date:'',deposit_annual_rate:'0'});
const flowForm = ref({day:new Date().toISOString().slice(0,10),amount:'',note:''});
const settingForm = ref({year:new Date(Date.now()+28800000).toISOString().slice(0,4),year_start:''});
const annualSettings=ref(null);
async function loadAnnualSettings(){const y=String(settingForm.value.year);if(!/^\d{4}$/.test(y))return;try{const result=await api('settings?year='+y);if(String(settingForm.value.year)!==y)return;annualSettings.value=result;settingForm.value.year_start=result.year_start??'';}catch(e){setMessage(errorText(e));}}
const menus = [
 {name:'资产总览',pages:['资产总览']},
 {name:'资产管理',pages:['资产管理']},
 {name:'资金变动',pages:['资金变动']},
 {name:'收益分析',pages:['收益分析']},
 {name:'家庭记账',pages:['家庭记账']},
 {name:'系统设置',pages:['系统设置','数据源管理','分红记录']}
];
const activeMenu=computed(()=>menus.find(item=>item.pages.includes(page.value))||menus[0]);
const navIcons={
 '资产总览':'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 '资产管理':'M3 7h18v13H3z M3 11h18 M8 7V4h8v3 M16 15h2',
 '资金变动':'M4 7h15m-4-4 4 4-4 4 M20 17H5m4-4-4 4 4 4',
 '家庭记账':'M4 4h16v16H4z M7 8h10 M7 12h10 M7 16h5',
 '收益分析':'M3 3v18h18 M6 15l5-5 4 3 6-7',
 '系统设置':'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l2 2 M17 17l2 2 M19 5l-2 2 M7 17l-2 2'
};
const pnlClass=v=>hideAmounts.value||v==null||!Number.isFinite(Number(v))?'':Number(v)>0?'pnl-up':Number(v)<0?'pnl-down':'pnl-flat';
const marketNames={CN:'A股',HK:'港股',US:'美股',CRYPTO:'数字货币',GOLD:'黄金',FUND:'场外基金',DEPOSIT:'银行存款',CASH:'现金',MANUAL:'其他资产'};
const marketColors={CN:'#5578fa',HK:'#9b75f5',US:'#17a9bd',CRYPTO:'#e7a33a',GOLD:'#d2a24c',FUND:'#a36be7',DEPOSIT:'#29a58c',CASH:'#8b9bb6',MANUAL:'#e27c92'};
const overviewMix=computed(()=>{
 if(!data.value?.complete||!Array.isArray(data.value.details))return [];
 const groups=new Map();
 for(const x of data.value.details){
   if(x.amount==null)return [];
   const n=Number(x.amount);
   if(!Number.isFinite(n)||n<0)return [];
   if(n>0)groups.set(x.market,(groups.get(x.market)||0)+n);
 }
 const sum=[...groups.values()].reduce((a,b)=>a+b,0);
 return sum>0?[...groups].sort((a,b)=>b[1]-a[1]).map(([key,value])=>({key,label:marketNames[key]||key,color:marketColors[key]||'#8293ad',share:value/sum*100})): [];
});
const amount = v => hideAmounts.value ? '••••••' : (v == null ? '—' : (() => { try { const n = new Decimal(String(v)); if (!n.isFinite()) return String(v); const rounded = n.toDecimalPlaces(0, Decimal.ROUND_HALF_UP); return rounded.isZero() ? '0' : rounded.toFixed(0); } catch { return String(v); } })());
const quantityText = v => hideAmounts.value ? '••••••' : (v == null ? '—' : String(v));
function latestFetchTime(x){
  const localValuation=['CASH','MANUAL','DEPOSIT'].includes(x.market);
  const stamp=localValuation?x.fx?.fetched_at:x.quote?.fetched_at;
  if(!stamp)return localValuation&&x.currency==='CNY'?'无需采集':'—';
  const time=Date.parse(stamp);
  if(!Number.isFinite(time))return '—';
  const formatted=new Date(time+8*3600000).toISOString().slice(0,19).replace('T',' ');
  return localValuation?'汇率 '+formatted:formatted;
}
const errorText = e => e?.message || '请求失败';
const api = async (path, method='GET', body) => {
  const response = await fetch('/api/'+path, {
    method,
    credentials:'same-origin',
    headers: { 'Content-Type':'application/json' },
    ...(body === undefined ? {} : {body:JSON.stringify(body)})
  });
  const result = await response.json().catch(()=>({error:'服务器返回了无效响应'}));
  if(response.status===401 && path!=='login'){loggedIn.value=false;data.value=null;dashboardData.value=null;}
  if (!response.ok) throw new Error(result.error || ('HTTP '+response.status));
  return result;
};
const setMessage = (s) => { message.value=s; };
async function login(){
 if(!inputToken.value||signingIn.value)return;
 signingIn.value=true;loginError.value='';
 try {await api('login','POST',{password:inputToken.value});loggedIn.value=true;await loadPage();}
 catch(e){loggedIn.value=false;loginError.value=errorText(e);}
 finally{inputToken.value='';signingIn.value=false;}
}
async function logout(){
 try{await api('logout','POST');loggedIn.value=false;data.value=null;dashboardData.value=null;assets.value=[];page.value='资产总览';}
 catch(e){setMessage(errorText(e));}
}
async function restoreSession(){
 try{await api('session');loggedIn.value=true;await loadPage();}
 catch{loggedIn.value=false;}
 finally{checkingSession.value=false;}
}
async function loadPage(){
  if(!loggedIn.value) return;
  loading.value=true; message.value='';
  try {
    if(page.value==='资产总览'||page.value==='账户汇总') { await Promise.all([api('overview').then(x=>data.value=x),api('dashboard').then(x=>dashboardData.value=x)]); }
    else if(page.value==='资产管理') { const [a,b]=await Promise.all([api('overview'),api('accounts')]);data.value=a;assets.value=a.details;accounts.value=b; if(allocationOpen.value)await loadAllocationDetails(); }
    else if(page.value==='账户管理') { assets.value=await api('assets'); accounts.value=await api('accounts'); }
    else if(page.value==='资金变动') await loadFundChangeData();
    else if(page.value==='数据源管理') sourceConfigs.value=await api('source-configs');
    else if(page.value==='交易记录') { assets.value=await api('assets'); trades.value=await api('trades'); if(!tradeForm.value.asset_id&&assets.value.length)tradeForm.value.asset_id=assets.value[0].id; }
    else if(page.value==='分红记录') { const [a,d,e]=await Promise.all([api('assets'),api('dividends'),api('dividend-events')]);assets.value=a;dividends.value=d;dividendEvents.value=e;const securities=a.filter(x=>['CN','HK','US'].includes(x.market));if(!securities.some(x=>x.id===dividendForm.value.asset_id))dividendForm.value.asset_id=securities[0]?.id||'';if(!securities.some(x=>x.id===dividendEventForm.value.asset_id))dividendEventForm.value.asset_id=securities[0]?.id||''; }
    else if(page.value==='现金划转') { assets.value=await api('assets'); transfers.value=await api('cash-transfers'); }
    else if(page.value==='收益分析') {
      performance.value=null;performanceOverview.value=null;returnsData.value=null;snapshots.value=[];returnsCalendar.value=[];
      await Promise.all([
        api('overview').then(x=>performanceOverview.value=x),
        api('performance').then(x=>performance.value=x),
        api('snapshots').then(x=>snapshots.value=x),
        changeCalendarMonth(),changeReturnsPeriod()
      ]);
    }
    else if(page.value==='系统设置') await loadAnnualSettings();
  } catch(e){setMessage(errorText(e));}
  finally {loading.value=false;}
}
async function loadFundChangeData(){
 const [a,t,ct,f,l,d]=await Promise.all([api('assets'),api('trades'),api('cash-transfers'),api('flows'),api('fund-changes'),api('dividends')]);
 assets.value=a;trades.value=t;transfers.value=ct;flows.value=f;fundChanges.value=l;dividends.value=d;
 if(!tradeForm.value.asset_id&&a.length)tradeForm.value.asset_id=a.find(x=>['CN','HK','US'].includes(x.market))?.id||'';
 if(!transferForm.value.from_asset_id){const cash=a.filter(x=>x.market==='CASH'&&x.asset_type!=='负债');transferForm.value.from_asset_id=cash[0]?.id||'';transferForm.value.to_asset_id=cash.find(x=>x.id!==cash[0]?.id&&x.currency===cash[0]?.currency)?.id||'';}
}
const deletedFundRefs=computed(()=>new Set(fundChanges.value.filter(x=>x.action==='删除').map(x=>x.reference_id)));
function canDeleteFundChange(x){
 if(!x.reference_id||x.action==='删除'||deletedFundRefs.value.has(x.reference_id))return false;
 if(x.category==='证券交易'){const t=trades.value.find(v=>v.id===x.reference_id);return !!t&&!t.margin_account_id&&t.before_quantity!==null&&t.before_cost!==null&&t.before_cash_quantity!==null;}
 if(x.category==='账户划转'){const t=transfers.value.find(v=>v.id===x.reference_id);return !!t&&t.from_version_after!==null&&t.to_version_after!==null;}
 if(x.category==='外部资金流')return flows.value.some(v=>v.id===x.reference_id);
 if(x.category==='现金分红'){const d=dividends.value.find(v=>v.id===x.reference_id);return !!d&&!!d.cash_asset_id&&d.cash_version_after!==null;}
 return false;
}
async function deleteFundChange(x){
 if(!canDeleteFundChange(x))return;
 if(!confirm('确定删除这条资金记录？系统会先检查关联账户是否仍处于可安全恢复的状态，并保留本次删除审计记录。'))return;
 const endpoint={'证券交易':'trades/','账户划转':'cash-transfers/','外部资金流':'flows/','现金分红':'dividends/'}[x.category];
 try{await api(endpoint+x.reference_id,'DELETE');await loadFundChangeData();setMessage('记录已删除，资金恢复结果及删除操作已写入资金变动记录');}
 catch(e){setMessage(errorText(e));}
}
async function go(name){
  if(name!==page.value)allocationOpen.value=false;
  page.value=name; closeAssetEditor(); await loadPage();
}
function onAssetMarketChange(){
  const market=assetForm.value.market;
  const forced={CASH:'现金',CRYPTO:'数字货币',GOLD:'实物黄金',FUND:'场外基金',DEPOSIT:'银行存款'};
  if(forced[market])assetForm.value.asset_type=forced[market];
  else if(assetForm.value.asset_type==='银行存款')assetForm.value.asset_type='证券';
  if(market==='DEPOSIT'){assetForm.value.symbol='';assetForm.value.cost='1';}
  if(market!=='US'||assetForm.value.currency!=='USD')assetForm.value.margin_principal='0';
}
function onAssetTypeChange(){
  if(assetForm.value.asset_type==='银行存款'){
    assetForm.value.market='DEPOSIT';assetForm.value.symbol='';assetForm.value.cost='1';
  }else if(assetForm.value.market==='DEPOSIT')assetForm.value.market='MANUAL';
}
function recognizeAssetSymbol(){
  if(assetForm.value.market==='DEPOSIT'){assetForm.value.symbol='';assetForm.value.asset_type='银行存款';assetForm.value.cost='1';return;}
  if(assetForm.value.market==='FUND'){assetForm.value.symbol=String(assetForm.value.symbol||'').trim();assetForm.value.currency='CNY';assetForm.value.asset_type='场外基金';return;}
  if(assetForm.value.market==='GOLD'){assetForm.value.symbol='AU9999';assetForm.value.currency='CNY';assetForm.value.asset_type='实物黄金';return;}
  const raw=String(assetForm.value.symbol||'').trim().toUpperCase();
  if(!raw||assetForm.value.market==='CASH'||assetForm.value.market==='MANUAL')return;
  if(/^\d{6}$/.test(raw)&&assetForm.value.market==='CN'){
    assetForm.value.symbol=(raw.startsWith('6')||raw.startsWith('5')?'SH':raw.startsWith('4')||raw.startsWith('8')?'BJ':'SZ')+raw;
    assetForm.value.currency='CNY';
  }else if(/^\d{1,5}$/.test(raw)&&assetForm.value.market==='HK'){
    assetForm.value.symbol=raw.padStart(5,'0');assetForm.value.currency='HKD';
  }else if(assetForm.value.market==='CRYPTO'){
    assetForm.value.symbol=raw.replace(/-USD$/,'').replace(/^XBT$/,'BTC');assetForm.value.currency='USD';assetForm.value.asset_type='数字货币';
  }else if(assetForm.value.market==='US'){
    assetForm.value.symbol=raw.replace(/\.US$/,'');
    assetForm.value.currency='USD';
  }
}
const expandedAccounts=ref([]);
const assetEditorOpen=ref(false);
function toggleAccount(name){expandedAccounts.value=expandedAccounts.value.includes(name)?expandedAccounts.value.filter(x=>x!==name):[...expandedAccounts.value,name];}
function showAccount(name){if(!expandedAccounts.value.includes(name))toggleAccount(name);}
function accountTotal(name){const a=accounts.value.find(x=>x.name===name);return a?.complete?amount(a.total_cny)+' CNY':'估值不完整';}
function openAssetEditor(account){clearAssetForm();if(account)assetForm.value.account=account;assetEditorOpen.value=true;}
function closeAssetEditor(){clearAssetForm();assetEditorOpen.value=false;}
async function editAsset(item){
  assetEditorOpen.value=true;
  editingId.value=item.id;
  assetForm.value={name:item.name,asset_type:item.asset_type||'证券',account:item.account,market:item.market,symbol:item.symbol,currency:item.currency,quantity:item.quantity,cost:item.cost,manual_price:item.manual_price||'1',sector:item.sector||'未分类',margin_principal:item.margin_principal||'0',deposit_start_date:item.deposit_start_date||new Date(Date.now()+28800000).toISOString().slice(0,10),deposit_end_date:item.deposit_end_date||'',deposit_annual_rate:item.deposit_annual_rate||'0'};
  window.scrollTo({top:0,behavior:'smooth'});
}
function clearAssetForm(){
  editingId.value='';
  assetForm.value={name:'',asset_type:'证券',account:'默认账户',market:'CN',symbol:'',currency:'CNY',quantity:'',cost:'0',manual_price:'1',sector:'未分类',margin_principal:'0',deposit_start_date:new Date(Date.now()+28800000).toISOString().slice(0,10),deposit_end_date:'',deposit_annual_rate:'0'};
}
async function saveAsset(){
  try {
    recognizeAssetSymbol();
    const body={...assetForm.value};
    await api(editingId.value?'assets/'+editingId.value:'assets',editingId.value?'PUT':'POST',body);
    closeAssetEditor(); await loadPage(); showAccount(body.account); setMessage('资产已保存');
  } catch(e){setMessage(errorText(e));}
}
async function deleteAsset(id){
  if(!confirm('确定删除这项资产？')) return;
  try {await api('assets/'+id,'DELETE');await loadPage();setMessage('已删除');}
  catch(e){setMessage(errorText(e));}
}

async function saveTrade(){
  try {const result=await api('trades','POST',tradeForm.value);await loadFundChangeData();tradeForm.value={...tradeForm.value,quantity:'',price:'',fee:'0',note:''};setMessage('交易已登记；最新持仓 '+quantityText(result.quantity)+'，加权成本 '+amount(result.average_cost)+'，现金余额 '+amount(result.cash_balance)+'，本次已实现盈亏 '+amount(result.realized_pnl));}
  catch(e){setMessage(errorText(e));}
}
async function saveDividendEvent(){
  try {const result=await api('dividend-events','POST',dividendEventForm.value);dividendEvents.value=await api('dividend-events');dividendEventForm.value={...dividendEventForm.value,per_share:'',note:''};setMessage('分红计划已登记；按登记时持仓 '+quantityText(result.expected_shares)+' 股，预计税前分红 '+amount(result.expected_gross)+' '+result.currency);}
  catch(e){setMessage(errorText(e));}
}
async function setDividendEventStatus(item,status){
  try {await api('dividend-events/'+item.id,'PUT',{status});dividendEvents.value=await api('dividend-events');setMessage('分红计划状态已更新');}
  catch(e){setMessage(errorText(e));}
}
async function saveDividend(){
  try {const result=await api('dividends','POST',dividendForm.value);dividends.value=await api('dividends');fundChanges.value=await api('fund-changes');dividendForm.value={...dividendForm.value,gross_amount:'',tax_amount:'0',note:''};setMessage('分红已登记；税后到账 '+amount(result.net)+'，现金余额 '+amount(result.cash_balance));}
  catch(e){setMessage(errorText(e));}
}
async function saveTransfer(){
  try {const result=await api('cash-transfers','POST',transferForm.value);await loadFundChangeData();transferForm.value={...transferForm.value,amount:'',fee:'0',note:''};setMessage('划转成功；转出余额 '+amount(result.from_balance)+'，转入余额 '+amount(result.to_balance));}
  catch(e){setMessage(errorText(e));}
}
async function saveFlow(){
  try {await api('flows','POST',flowForm.value);await loadFundChangeData();flowForm.value={day:new Date().toISOString().slice(0,10),amount:'',note:''};setMessage('资金变动已记录');}
  catch(e){setMessage(errorText(e));}
}
async function refreshSnapshotViews(){
  await Promise.all([api('snapshots').then(x=>snapshots.value=x),changeCalendarMonth(),api('overview').then(x=>performanceOverview.value=x),changeReturnsPeriod()]);
}
async function makeSnapshot(){
  if(snapshotBusy.value)return;
  snapshotBusy.value=true;
  try {const result=await api('snapshots','POST');if(result.ok){calendarMonth.value=new Date(Date.now()+28800000).toISOString().slice(0,7);await refreshSnapshotViews();}setMessage(result.ok?'快照已生成':result.error);}
  catch(e){setMessage(errorText(e));}
  finally{snapshotBusy.value=false;}
}
async function deleteSnapshot(day){
  if(snapshotBusy.value||!confirm('确定删除 '+day+' 的快照？')) return;
  snapshotBusy.value=true;
  try {await api('snapshots/'+day,'DELETE');await refreshSnapshotViews();setMessage('快照已删除');}
  catch(e){setMessage(errorText(e));}
  finally{snapshotBusy.value=false;}
}
async function refreshQuotes(){
  if(loading.value)return;
  loading.value=true;setMessage('正在更新行情，本次最多处理6个证券或汇率');
  try {const result=await api(page.value==='资产总览'?'refresh?dashboard=1':'refresh','POST');await loadPage();setMessage('本批采集成功 '+result.filter(x=>x.ok).length+'/'+result.length+'；'+result.filter(x=>!x.ok).map(x=>x.symbol+': '+(x.error||'数据源均失败，请查看行情日志')).join('；'));}
  catch(e){setMessage(errorText(e));}
  finally{loading.value=false;}
}
let calendarRequest=0,returnRequest=0;
async function changeCalendarMonth(){
  const month=calendarMonth.value,id=++calendarRequest;
  returnsCalendar.value=[];
  if(!month){calendarLoading.value=false;return;}
  calendarLoading.value=true;
  try {const result=await api('returns-calendar?month='+encodeURIComponent(month));if(id===calendarRequest)returnsCalendar.value=[...result.days].reverse();}
  catch(e){if(id===calendarRequest)setMessage(errorText(e));}
  finally{if(id===calendarRequest)calendarLoading.value=false;}
}
async function changeReturnsPeriod(){
  const id=++returnRequest;returnsData.value=null;
  try {const result=await api('returns?period='+returnsPeriod.value);if(id===returnRequest)returnsData.value=result;}
  catch(e){if(id===returnRequest)setMessage(errorText(e));}
}
async function loadAllocationDetails(){
  if(allocationLoading.value)return;
  allocationLoading.value=true;
  try {allocation.value=await api('allocation');}
  catch(e){setMessage(errorText(e));}
  finally{allocationLoading.value=false;}
}
function onAllocationToggle(event){
  allocationOpen.value=event.target.open;
  if(allocationOpen.value)loadAllocationDetails();
}
function beijingTime(value){
  const timestamp=Date.parse(value);
  return Number.isFinite(timestamp)?new Date(timestamp+28800000).toISOString().slice(0,19).replace('T',' '):'—';
}
const allocationShare=(items,item)=>{if(items.some(x=>!x.complete))return 0;const total=items.reduce((s,x)=>s+(Number(x.value_cny)||0),0);return total>0?Math.max(0,Math.min(100,(Number(item.value_cny)||0)/total*100)):0};
async function saveSourceConfig(item){
  try {await api('source-configs/'+item.id,'PUT',{name:item.name,url_template:item.url_template,enabled:item.enabled,priority:Number(item.priority)});sourceConfigs.value=await api('source-configs');setMessage(item.name+' 配置已保存');}
  catch(e){setMessage(errorText(e));}
}
async function testSourceConfig(item){
  const samples={CN:{symbol:'SH600900',currency:'CNY'},HK:{symbol:'00700',currency:'HKD'},US:{symbol:'QQQM',currency:'USD'},CRYPTO:{symbol:'BTC',currency:'USD'},GOLD:{symbol:'AU9999',currency:'CNY'},FUND:{symbol:'000001',currency:'CNY'},FX:{symbol:'USD',currency:'CNY'}};
  try {sourceTestResults.value={...sourceTestResults.value,[item.id]:{loading:true}};const result=await api('source-test','POST',{id:item.id,...samples[item.market]});sourceTestResults.value={...sourceTestResults.value,[item.id]:result};sourceConfigs.value=await api('source-configs');}
  catch(e){sourceTestResults.value={...sourceTestResults.value,[item.id]:{ok:false,error:errorText(e)}};}
}
async function saveSettings(){
  try {await api('settings','POST',settingForm.value);await loadAnnualSettings();setMessage('年度基准已保存');}
  catch(e){setMessage(errorText(e));}
}
async function exportBackup(){
  try {
    const result=await api('export');
    const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='www-qqq-backup.json';a.click();URL.revokeObjectURL(url);
  } catch(e){setMessage(errorText(e));}
}

const dashboardFrom=computed(()=>dashboardData.value?dayOffset(dashboardData.value.today,1-dashboardRange.value):'');
const dashAssetChart=computed(()=>chartGeometry(dashboardData.value?.snapshots||[],'total',dashboardFrom.value,dashboardData.value?.today||''));
const dashPnlChart=computed(()=>chartGeometry(dashboardData.value?.snapshots||[],'daily_pnl',dashboardFrom.value,dashboardData.value?.today||'',{zero:true}));
const monthlyPnl=computed(()=>{
  if(!dashboardData.value)return {amount:null,count:0};
  const month=dashboardData.value.today.slice(0,7);
  const values=dashboardData.value.snapshots.filter(x=>x.day.startsWith(month)&&x.daily_pnl!=null).map(x=>new Decimal(x.daily_pnl));
  return {amount:values.length?values.reduce((sum,v)=>sum.plus(v),new Decimal(0)).toFixed():null,count:values.length};
});
const dashboardMarkets=computed(()=>(dashboardData.value?.markets||[]).map(m=>({
  ...m,spark:chartGeometry(m.history,'price',dashboardFrom.value,dashboardData.value.today,{width:240,height:62,left:5,right:5,top:5,bottom:5})
})));
function formatWhole(v){
  if(v==null)return '—';
  try{return new Decimal(v).toDecimalPlaces(0,Decimal.ROUND_HALF_UP).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g,',');}catch{return '—';}
}
const dashAmount=v=>hideAmounts.value?'••••••':formatWhole(v);
function marketPrice(item,raw=item.quote?.price){
  if(raw==null)return '—';
  try{return item.market==='FX'?new Decimal(raw).toFixed(4):formatWhole(raw);}catch{return '—';}
}
function marketMovement(item){
  const quote=item.quote;
  if(!quote)return null;
  const previous=quote.previous_close??item.previous?.price;
  if(previous==null)return null;
  try{const prev=new Decimal(previous);if(!prev.gt(0))return null;const pct=new Decimal(quote.price).minus(prev).div(prev).times(100);return {value:pct.toFixed(2),label:quote.previous_close!=null?'较前收':'较上一报价日'};}catch{return null;}
}
function quoteDateLabel(item){
  if(!item.quote)return '暂无有效报价';
  const freshness=item.quote.day===dashboardData.value?.today?'当日报价':'最近报价';
  const at=item.quote.quality==='daily_reference'?item.quote.day:beijingTime(item.quote.quoted_at).slice(0,16);
  return freshness+' · '+at;
}

const snapshotPoints = computed(()=>{const items=[...snapshots.value].filter(x=>Number.isFinite(Number(x.total))).sort((a,b)=>a.day.localeCompare(b.day));if(items.length<2)return '';const vals=items.map(x=>Number(x.total)),lo=Math.min(...vals),hi=Math.max(...vals),span=hi-lo||1;return vals.map((v,i)=>`${40+i*720/(vals.length-1)},${180-(v-lo)*145/span}`).join(' ')});
const grouped = computed(()=>{
  const map=new Map();
  for(const item of (data.value?.details||[])){if(!map.has(item.account))map.set(item.account,[]);map.get(item.account).push(item);}
  return [...map.entries()];
});
let timer;
onMounted(()=>{restoreSession();timer=setInterval(()=>{if(loggedIn.value&&!document.hidden&&page.value==='资产总览'&&!loading.value)loadPage();},60000);});
onUnmounted(()=>clearInterval(timer));
</script>

<template>
  <section v-if="checkingSession" class="login-screen"></section>
  <section v-else-if="!loggedIn" class="login-screen">
    <form class="login-box" @submit.prevent="login">
      <input v-model="inputToken" type="password" placeholder="请输入访问密码" autocomplete="current-password" autofocus required>
      <button type="submit" :disabled="signingIn">{{signingIn?'验证中…':'进入'}}</button>
      <p class="login-error">{{loginError}}</p>
    </form>
  </section>

  <div v-else class="app-shell" :class="{simple}">
    <header class="topbar">
      <strong class="brand"><span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 8-10M15 5h6v6"/></svg></span><span>WWW <b>QQQ</b></span></strong>
      <div class="top-actions">
        <button class="subtle theme-toggle" type="button" @click="toggleTheme" :aria-pressed="darkMode" :aria-label="darkMode?'切换日间模式':'切换夜间模式'">{{darkMode?'☀ 日间':'☾ 夜间'}}</button>
        <button class="subtle" @click="simple=!simple">{{simple?'管理模式':'展示模式'}}</button>
        <button class="subtle" @click="hideAmounts=!hideAmounts">{{hideAmounts?'显示金额':'隐藏金额'}}</button>
        <button class="subtle" @click="logout">退出</button>
      </div>
    </header>
    <aside class="sidebar">
      <button v-for="item in menus" :key="item.name" :class="{active:activeMenu.name===item.name}" :aria-current="activeMenu.name===item.name?'page':undefined" @click="go(item.pages.includes(page)?page:item.pages[0])"><svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="navIcons[item.name]"/></svg><span>{{item.name}}</span></button>
    </aside>
    <main class="main">
      <div class="page-heading"><h1>{{activeMenu.name}}</h1><button class="refresh-button" v-if="page==='资产总览'||page==='资产管理'" @click="refreshQuotes" :disabled="loading"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5M5 9a8 8 0 0 1 13-4l2 3M4 16l2 3a8 8 0 0 0 13-4"/></svg>{{loading?'处理中…':'更新行情'}}</button></div>
      <nav v-if="activeMenu.pages.length>1" class="section-tabs" aria-label="功能切换"><button v-for="tab in activeMenu.pages" :key="tab" type="button" :aria-pressed="page===tab" :class="{active:page===tab}" @click="go(tab)">{{tab}}</button></nav>
      <p v-if="message" class="notice" role="status">{{message}}</p>
      <div v-if="loading" class="loading">正在加载…</div>

      <template v-if="page==='资产总览'||page==='账户汇总'">
        <template v-if="data">
          <div class="summary-grid overview-grid">
            <article class="summary-card primary"><div class="metric-head"><span>当前总资产（人民币）</span><span class="metric-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path :d="navIcons['资产管理']"/></svg></span></div><strong>{{amount(data.total)}}</strong><small class="valuation-status"><i :class="{incomplete:!data.complete}"></i>{{data.complete?'当前估值完整':'存在缺失行情或汇率，暂不汇总'}}</small></article>
            <article class="summary-card daily-card"><div class="metric-head"><span>今日盈亏</span><span class="metric-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path :d="navIcons['收益分析']"/></svg></span></div><strong :class="pnlClass(data.daily)">{{amount(data.daily)}}</strong><small>以昨日自然日快照为基准，23:50固定记录</small></article>
            <article class="summary-card yearly-card"><div class="metric-head"><span>今年总盈亏</span><span class="metric-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v16H4z M4 9h16 M8 3v4 M16 3v4 M8 17l3-3 2 2 3-3"/></svg></span></div><strong :class="pnlClass(data.yearly)">{{amount(data.yearly)}}</strong><small>按年初基准及资金流水计算</small></article>
            <article v-if="page==='资产总览'" class="summary-card monthly-card"><div class="metric-head"><span>本月已记录收益</span><span class="metric-icon" aria-hidden="true">月</span></div><strong :class="pnlClass(monthlyPnl.amount)">{{dashAmount(monthlyPnl.amount)}}</strong><small>已记录 {{monthlyPnl.count}} 天 · 未记录日期不计入</small></article>
          </div>
          <template v-if="page==='资产总览'">
            <section class="dashboard-section" aria-label="重点行情">
              <div class="dashboard-heading"><div><h2>重点行情</h2><small>{{dashboardRange}} 日走势图 · 报价时间（北京时间）</small></div><span v-if="dashboardData" class="market-asof">{{dashboardData.today}}</span></div>
              <div v-if="dashboardData" class="market-watch-grid">
                <article v-for="m in dashboardMarkets" :key="m.key" class="watch-card" :style="{'--watch-color':m.color}">
                  <div class="watch-top"><span class="watch-icon">{{m.icon}}</span><div><b>{{m.label}}</b><small>{{m.key==='FX:USD'?'USD/CNY':m.symbol}}</small></div></div>
                  <div class="watch-price"><strong>{{marketPrice(m)}}</strong><span>{{m.unit}}</span></div>
                  <div v-if="marketMovement(m)" class="watch-movement" :class="Number(marketMovement(m).value)>0?'pnl-up':Number(marketMovement(m).value)<0?'pnl-down':'pnl-flat'">{{Number(marketMovement(m).value)>0?'+':''}}{{marketMovement(m).value}}% <small>{{marketMovement(m).label}}</small></div>
                  <div v-else class="watch-movement muted">暂无可比报价</div>
                  <svg v-if="m.spark.points.length>1" class="watch-spark" viewBox="0 0 240 62" role="img" :aria-label="m.label+'历史报价走势'"><polygon :points="m.spark.area" fill="currentColor" opacity=".10"/><polyline :points="m.spark.line" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/><circle v-for="p in m.spark.points" :key="p.day" :cx="p.x" :cy="p.y" r="2" fill="currentColor"><title>{{p.day}} · {{marketPrice(m,p.value)}}</title></circle></svg>
                  <div v-else class="watch-spark-empty">{{m.spark.points.length?'等待更多历史报价':'暂无历史报价'}}</div>
                  <div class="watch-date" :class="{'watch-old':m.quote&&m.quote.day!==dashboardData.today}">{{quoteDateLabel(m)}}</div>
                  <small class="watch-source">{{m.quote?.source||'未取得行情'}}<span v-if="m.quote?.quality==='usdt_usd_estimate'"> · USDT 参考价</span><span v-else-if="m.quote?.quality==='daily_reference'"> · 日度参考价</span></small>
                </article>
              </div>
              <p v-else class="muted">行情看板数据尚未加载，点击更新行情后重试。</p>
            </section>
            <section class="dashboard-section" aria-label="资产与收益走势">
              <div class="dashboard-heading"><div><h2>资产与收益走势</h2><small>人民币 · 已记录快照</small></div><div class="dashboard-range" aria-label="统计区间"><button v-for="n in [7,30,90]" :key="n" type="button" :class="{active:dashboardRange===n}" :aria-pressed="dashboardRange===n" @click="dashboardRange=n">{{n}}日</button></div></div>
              <div class="dashboard-charts">
                <article class="panel dashboard-chart-card">
                  <div class="chart-heading"><div><h2>净资产趋势</h2><small>{{dashAssetChart.points.length}} 个记录日</small></div><div><small class="chart-kpi-label">当前净资产</small><strong>{{dashAmount(data.total)}}</strong></div></div>
                  <template v-if="!hideAmounts&&dashAssetChart.points.length">
                    <div class="chart-y"><span>{{dashAmount(dashAssetChart.max)}}</span><span>{{dashAmount((dashAssetChart.max+dashAssetChart.min)/2)}}</span><span>{{dashAmount(dashAssetChart.min)}}</span></div>
                    <svg class="dashboard-plot asset-plot" viewBox="0 0 640 190" role="img" aria-label="实际资产快照趋势图">
                      <defs><linearGradient id="home-asset-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="currentColor" stop-opacity=".30"/><stop offset="100%" stop-color="currentColor" stop-opacity=".02"/></linearGradient></defs>
                      <line v-for="y in [12,94,176]" :key="y" x1="12" x2="628" :y1="y" :y2="y" class="chart-gridline"/>
                      <polygon v-if="dashAssetChart.area" :points="dashAssetChart.area" fill="url(#home-asset-fill)"/>
                      <polyline v-if="dashAssetChart.points.length>1" :points="dashAssetChart.line" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
                      <circle v-for="p in dashAssetChart.points" :key="p.day" :cx="p.x" :cy="p.y" r="3.2" fill="currentColor"><title>{{p.day}} · {{dashAmount(p.value)}} 元</title></circle>
                    </svg>
                    <div class="chart-x"><span>{{dashboardFrom.slice(5)}}</span><span>{{dashboardData.today.slice(5)}}</span></div>
                  </template>
                  <p v-else class="chart-empty">{{hideAmounts?'金额已隐藏':'暂无有效快照，等待每日记录'}}</p>
                </article>
                <article class="panel dashboard-chart-card">
                  <div class="chart-heading"><div><h2>每日盈亏</h2><small>{{dashPnlChart.points.length}} 个有效收益日</small></div><div><small class="chart-kpi-label">今日盈亏</small><strong :class="pnlClass(data.daily)">{{dashAmount(data.daily)}}</strong></div></div>
                  <template v-if="!hideAmounts&&dashPnlChart.points.length">
                    <div class="chart-y"><span>{{dashAmount(dashPnlChart.max)}}</span><span>{{dashAmount((dashPnlChart.max+dashPnlChart.min)/2)}}</span><span>{{dashAmount(dashPnlChart.min)}}</span></div>
                    <svg class="dashboard-plot pnl-plot" viewBox="0 0 640 190" role="img" aria-label="每日资产快照收益柱状图">
                      <line v-for="y in [12,94,176]" :key="y" x1="12" x2="628" :y1="y" :y2="y" class="chart-gridline"/>
                      <line x1="12" x2="628" :y1="dashPnlChart.zeroY" :y2="dashPnlChart.zeroY" class="chart-zero"/>
                      <rect v-for="p in dashPnlChart.points" :key="p.day" :x="p.x-dashPnlChart.barWidth/2" :y="Math.min(p.y,dashPnlChart.zeroY)" :width="dashPnlChart.barWidth" :height="Math.max(1,Math.abs(p.y-dashPnlChart.zeroY))" rx="2" :class="p.value>0?'chart-bar-up':p.value<0?'chart-bar-down':'chart-bar-flat'"><title>{{p.day}} · {{dashAmount(p.value)}} 元</title></rect>
                    </svg>
                    <div class="chart-x"><span>{{dashboardFrom.slice(5)}}</span><span>{{dashboardData.today.slice(5)}}</span></div>
                  </template>
                  <p v-else class="chart-empty">{{hideAmounts?'金额已隐藏':'暂无可用每日收益记录'}}</p>
                </article>
              </div>
              <p class="dashboard-caption">走势图仅使用实际报价及快照，缺失日期不生成数据。首页当前金额可能与最近一次 23:50 快照不同。</p>
            </section>
          </template>
          <section v-if="page==='资产总览'&&!hideAmounts&&overviewMix.length" class="panel overview-mix"><div class="panel-heading"><h2>资产构成</h2><span class="muted">按净资产 · 人民币折算</span></div><div class="mix-track" aria-hidden="true"><span v-for="x in overviewMix" :key="x.key" :style="{width:x.share+'%',background:x.color}" :title="x.label+' '+x.share.toFixed(1)+'%'"></span></div><div class="mix-legend"><span v-for="x in overviewMix" :key="x.key"><i :style="{background:x.color}"></i>{{x.label}} <b>{{x.share.toFixed(1)}}%</b></span></div></section>
          <template v-if="page==='账户汇总'">
            <section v-for="[account,items] in grouped" :key="account" class="panel">
              <h2>{{account}}</h2>
              <div v-for="item in items" :key="item.id" class="mobile-asset">
                <div><b>{{item.name}}</b><small>{{item.market}} · {{item.symbol}} · {{item.currency}}</small></div><strong>{{amount(item.amount)}}</strong>
              </div>
            </section>
          </template>
          <section v-else class="panel">
            <div class="panel-heading"><h2>资产明细</h2><span class="muted">最近获取时间为当前采用行情的采集时间（北京时间）</span></div>
            <div class="table-wrap"><table><thead><tr><th>资产</th><th>今日盈亏</th><th>最近获取时间</th></tr></thead>
              <tbody><tr v-for="x in data.details" :key="x.id"><td><span class="asset-identity"><span class="asset-avatar" :style="{background:marketColors[x.market]||'#8293ad'}" aria-hidden="true">{{(x.name||'·').slice(0,1)}}</span><span>{{x.name}}</span></span></td><td><span class="pnl-value" :class="pnlClass(x.daily_pnl)">{{amount(x.daily_pnl)}}</span></td><td class="quote-time">{{latestFetchTime(x)}}</td></tr></tbody>
            </table></div>
          </section>
          <p class="footnote">行情可能存在延迟；免费数据源不保证实时性。当前版本用于资产记录与估值核对，不用于交易执行。</p>
        </template>
      </template>

      <template v-else-if="page==='资产管理'">
        <section class="panel"><div class="panel-heading"><h2>账户概览</h2><button @click="openAssetEditor()">新增资产</button></div>
          <div class="account-grid"><button v-for="x in accounts" :key="x.name" type="button" class="account-card account-overview-button" @click="showAccount(x.name)"><b>{{x.name}}</b><strong>{{x.complete?amount(x.total_cny)+' CNY':'估值不完整'}}</strong><small>{{x.assets}} 项资产 · {{x.cash_assets}} 个现金账户</small><div v-for="cash in x.cash" :key="cash.id" class="cash-line"><span>{{cash.name}} · {{cash.currency}}</span><b>{{amount(cash.balance)}}</b></div></button></div>
          <p v-if="!accounts.length" class="muted">暂无账户，新增资产时填写账户名称即可自动建立账户。</p>
        </section>
        <section v-if="assetEditorOpen" id="asset-editor" class="panel">
          <h2>{{editingId?'编辑资产':'新增资产'}}</h2><p class="muted">现金账户：市场选择「现金」，账户名称请与对应证券账户保持一致，币种也必须一致。买卖及分红会自动更新该现金余额。</p>
          <form class="form-grid" @submit.prevent="saveAsset">
            <label>资产名称<input v-model.trim="assetForm.name" required maxlength="100"></label>
            <label>资产类别<select v-model="assetForm.asset_type" @change="onAssetTypeChange"><option v-for="x in ['证券','场内ETF','场外基金','实物黄金','数字货币','国债逆回购','银行存款','现金','理财','其他资产','负债']" :key="x">{{x}}</option></select></label>
            <label>账户<input v-model.trim="assetForm.account" required maxlength="100"></label>
            <label>估值方式<select v-model="assetForm.market" @change="onAssetMarketChange"><option value="CN">A股行情源</option><option value="HK">港股行情源</option><option value="US">美股行情源</option><option value="CRYPTO">数字货币行情源</option><option value="GOLD">黄金现货（元/克）</option><option value="FUND">场外基金（单位净值）</option><option value="DEPOSIT">银行存款（自动计息）</option><option value="CASH">现金余额</option><option value="MANUAL">手动估值</option></select></label>
            <p v-if="assetForm.market==='FUND'" class="muted">输入六位基金代码，数量填写持有份额，成本填写每份成本；使用已公布单位净值，不使用盘中估算净值。</p><p v-if="assetForm.market==='GOLD'" class="muted">黄金按 Au99.99 人民币/克估值，数量填写克数，成本填写每克成本。</p><p v-if="assetForm.market==='DEPOSIT'" class="muted wide">按本金 × 年化利率 × 实际计息天数 ÷ 365 计算单利；到期后停止计息，按所选币种折算人民币并计入资产快照。</p><label v-if="assetForm.market!=='DEPOSIT'">代码 / 行情代码<input v-model.trim="assetForm.symbol" @blur="recognizeAssetSymbol" :disabled="assetForm.market==='CASH'||assetForm.market==='MANUAL'" placeholder="例如 600900 / NVDA / BTC-USD / GC=F"></label>
            <label>行业分类<input v-model.trim="assetForm.sector" maxlength="60" placeholder="例如 公用事业、银行、科技"></label>
            <label>币种<select v-model="assetForm.currency"><option v-for="c in ['CNY','USD','HKD','JPY','EUR','GBP','SGD']" :key="c">{{c}}</option></select></label>
            <label>{{assetForm.market==='DEPOSIT'?'存款本金':assetForm.market==='CASH'?'现金余额':'持有数量'}}<input v-model="assetForm.quantity" inputmode="decimal" required></label>
            <label v-if="assetForm.market!=='DEPOSIT'">单位成本<input v-model="assetForm.cost" inputmode="decimal" required></label>
            <label v-if="assetForm.market==='DEPOSIT'">存入日期<input v-model="assetForm.deposit_start_date" type="date" required></label>
            <label v-if="assetForm.market==='DEPOSIT'">到期日期<input v-model="assetForm.deposit_end_date" type="date" :min="assetForm.deposit_start_date" required></label>
            <label v-if="assetForm.market==='DEPOSIT'">年化利率（%）<input v-model="assetForm.deposit_annual_rate" type="number" inputmode="decimal" min="0" max="100" step="0.0001" required></label>
            <label v-if="assetForm.market==='US'&&assetForm.currency==='USD'">融资金额（USD）<input v-model="assetForm.margin_principal" inputmode="decimal" min="0" placeholder="例如 5000；不使用融资填 0"></label>
            <p v-if="assetForm.market==='US'&&assetForm.currency==='USD'" class="muted wide">仅适用于当前这项美股持仓；该金额从持仓市值中扣除，收益率按自有成本计算。不自动借还款，也不计算利息。</p>
            <label v-if="assetForm.market==='MANUAL'">手动单价<input v-model="assetForm.manual_price" inputmode="decimal" required></label>
            <div class="form-actions"><button type="submit">{{editingId?'保存修改':'添加资产'}}</button><button type="button" class="secondary" @click="closeAssetEditor">取消</button></div>
          </form>
        </section>

        <section class="panel"><div class="panel-heading"><h2>账户资产明细</h2><div class="account-actions"><button class="small secondary" @click="expandedAccounts=grouped.map(x=>x[0])">全部展开</button><button class="small secondary" @click="expandedAccounts=[]">全部收起</button></div></div>
          <p class="muted">点击账户名称展开持仓；现金资产与证券账户同名且币种一致时可联动交易及分红。</p>
          <div v-for="[account,items] in grouped" :key="account" class="account-detail">
            <div class="account-detail-head"><button type="button" class="account-disclosure" :aria-expanded="expandedAccounts.includes(account)" @click="toggleAccount(account)"><span>{{expandedAccounts.includes(account)?'▾':'▸'}} {{account}}</span><small>{{items.length}} 项资产</small><strong>{{accountTotal(account)}}</strong></button><button class="small secondary" @click="openAssetEditor(account)">新增资产</button></div>
            <div v-if="expandedAccounts.includes(account)" class="table-wrap"><table><thead><tr><th>资产名称</th><th>类别</th><th>市场 / 代码</th><th>行业</th><th>数量</th><th>价格 / 币种</th><th>市场市值（人民币）</th><th>融资金额（USD）</th><th>净计入资产（人民币）</th><th>持仓盈亏</th><th>自有资金收益率</th><th>操作</th></tr></thead><tbody>
              <tr v-for="x in items" :key="x.id"><td>{{x.name}}</td><td>{{x.asset_type||'证券'}}</td><td>{{x.market==='DEPOSIT'?'银行存款 · '+x.currency:x.market+' · '+(x.market==='CASH'?x.currency:(x.symbol||'—'))}}<small v-if="x.market==='DEPOSIT'">{{x.deposit_start_date}} 至 {{x.deposit_end_date}} · 年化 {{x.deposit_annual_rate}}%</small></td><td>{{x.sector||'未分类'}}</td><td>{{['CASH','DEPOSIT'].includes(x.market)?amount(x.quantity):quantityText(x.quantity)}}</td><td>{{x.market==='DEPOSIT'?'—':amount(x.price)+' '+x.currency}}</td><td>{{amount(x.gross_amount)}}</td><td>{{x.market==='US'&&x.currency==='USD'?amount(x.margin_principal)+' USD':'—'}}</td><td>{{amount(x.amount)}}</td><td :class="pnlClass(x.holding_pnl)">{{amount(x.holding_pnl)}}</td><td>{{x.holding_return_pct==null?'—':String(x.holding_return_pct)+'%'}}</td><td><button class="small" @click="editAsset(x)">编辑</button><button class="small danger" @click="deleteAsset(x.id)">删除</button></td></tr>
            </tbody></table></div>
          </div>
        </section>
        <details class="panel consolidated-details" @toggle="onAllocationToggle">
          <summary>资产配置明细</summary>
          <p v-if="allocationLoading" class="muted">正在加载配置…</p>
        <template v-if="allocation">
          <p v-if="[...allocation.market,...allocation.currency,...allocation.sector].some(x=>!x.complete)" class="notice">部分行情或汇率已过期/缺失，相关分类金额和占比暂不完整，请先更新行情。</p>
          <section class="panel"><h2>按市场分布</h2><div v-for="x in allocation.market" :key="x.name" class="allocation-row"><div class="allocation-label"><b>{{x.name}}</b><span>{{x.complete?amount(x.value_cny)+' CNY':'估值不完整'}}</span></div><div class="allocation-track"><div class="allocation-fill" :style="{width:allocationShare(allocation.market,x)+'%'}"></div></div><small>{{allocationShare(allocation.market,x).toFixed(1)}}% · {{x.count}} 项</small></div></section>
          <section class="panel"><h2>按币种分布（人民币折算）</h2><div v-for="x in allocation.currency" :key="x.name" class="allocation-row"><div class="allocation-label"><b>{{x.name}}</b><span>{{x.complete?amount(x.value_cny)+' CNY':'估值不完整'}}</span></div><div class="allocation-track"><div class="allocation-fill" :style="{width:allocationShare(allocation.currency,x)+'%'}"></div></div><small>{{allocationShare(allocation.currency,x).toFixed(1)}}% · {{x.count}} 项</small></div></section>
          <section class="panel"><h2>按资产类别分布</h2><div v-for="x in allocation.type" :key="x.name" class="allocation-row"><div class="allocation-label"><b>{{x.name}}</b><span>{{x.complete?amount(x.value_cny)+' CNY':'估值不完整'}}</span></div><div class="allocation-track"><div class="allocation-fill" :style="{width:allocationShare(allocation.type,x)+'%'}"></div></div><small>{{allocationShare(allocation.type,x).toFixed(1)}}% · {{x.count}} 项</small></div></section>
          <section class="panel"><h2>按行业分布</h2><p class="muted">行业分类在资产管理中维护；未填写的资产归入「未分类」。</p><div v-for="x in allocation.sector" :key="x.name" class="allocation-row"><div class="allocation-label"><b>{{x.name}}</b><span>{{x.complete?amount(x.value_cny)+' CNY':'估值不完整'}}</span></div><div class="allocation-track"><div class="allocation-fill" :style="{width:allocationShare(allocation.sector,x)+'%'}"></div></div><small>{{allocationShare(allocation.sector,x).toFixed(1)}}% · {{x.count}} 项</small></div></section>
        </template>
        </details>
      </template>

      <template v-else-if="page==='收益分析'">
        <div v-if="performanceOverview" class="summary-grid">
          <article class="summary-card primary"><div class="metric-head"><span>当前净资产（人民币）</span></div><strong>{{amount(performanceOverview.total)}}</strong><small>扣除美股融资及负债</small></article>
          <article class="summary-card daily-card"><span>今日盈亏（人民币）</span><strong :class="pnlClass(performanceOverview.daily)">{{amount(performanceOverview.daily)}}</strong><small>与资产总览一致；缺少昨日快照时不估算</small></article>
          <article class="summary-card yearly-card"><span>今年总盈亏（人民币）</span><strong :class="pnlClass(performanceOverview.yearly)">{{amount(performanceOverview.yearly)}}</strong><small>扣除已登记的年度净外部资金流</small></article>
        </div>
        <section v-if="performanceOverview" class="panel">
          <div class="panel-heading"><h2>年度基准（{{performanceOverview.annual_baseline.year}}）</h2><button class="small secondary" @click="go('系统设置')">设置年度基准</button></div>
          <div class="table-wrap"><table><thead><tr><th>年初资产（人民币）</th><th>基准来源</th><th>行情状态</th></tr></thead><tbody><tr><td>{{amount(performanceOverview.annual_baseline.effective)}}</td><td>{{({custom:'自定义',snapshot:'1月1日快照',missing:'缺少基准'})[performanceOverview.annual_baseline.source]}}</td><td>{{performanceOverview.complete?'估值完整':'估值不完整'}}</td></tr></tbody></table></div>
          <p class="muted">年度盈亏按当前净资产减去年初基准和已登记净外部资金流计算；分红、已实现交易收益不再重复相加。</p>
        </section>
        <section class="panel">
          <div class="panel-heading"><h2>每日收益与资产快照</h2><div class="account-actions"><label>月份<input v-model="calendarMonth" type="month" @change="changeCalendarMonth"></label><button @click="makeSnapshot" :disabled="snapshotBusy||loading">{{snapshotBusy?'处理中…':'生成今日快照'}}</button></div></div>
          <p class="muted">北京时间每天 23:50 自动更新行情并记录资产及收益，周末同样记录；按所选月份展示，缺失日期不补造。</p>
          <p v-if="calendarLoading" class="muted">正在加载…</p>
          <div v-else-if="returnsCalendar.length" class="table-wrap"><table><thead><tr><th>日期</th><th>净资产（人民币）</th><th>每日收益（人民币）</th><th>外部资金流（人民币）</th><th>已实现盈亏</th><th>分红到账</th><th>快照记录</th><th>操作</th></tr></thead><tbody>
            <tr v-for="x in returnsCalendar" :key="x.day">
              <td>{{x.day}}</td><td>{{amount(x.snapshot)}}</td><td :class="pnlClass(x.daily_pnl)">{{amount(x.daily_pnl)}}</td>
              <td><div v-if="x.snapshot_detail">快照净入金：{{amount(x.snapshot_detail.external_flow)}}</div><div v-for="(f,i) in x.flows" :key="i">{{amount(f.amount)}} · {{f.note}}</div><span v-if="!x.snapshot_detail&&!x.flows.length">—</span></td>
              <td><div v-for="(t,i) in x.realized" :key="i">{{t.name}}：{{amount(t.realized_pnl)}} {{t.currency}}</div><span v-if="!x.realized.length">—</span></td>
              <td><div v-for="(d,i) in x.dividends" :key="i">{{d.name}}：{{amount(d.net_amount)}} {{d.currency}}</div><span v-if="!x.dividends.length">—</span></td>
              <td><template v-if="x.snapshot_detail"><b>{{x.snapshot_detail.capture_mode==='scheduled'?'自动':'手动'}}</b><small class="subline">{{beijingTime(x.snapshot_detail.created_at)}}</small><small v-if="x.snapshot_detail.refresh_note" class="subline" :title="x.snapshot_detail.refresh_note">{{x.snapshot_detail.refresh_note}}</small></template><span v-else>—</span></td>
              <td><button v-if="x.snapshot!=null" class="small danger" :disabled="snapshotBusy||loading" @click="deleteSnapshot(x.day)">删除快照</button><span v-else>—</span></td>
            </tr>
          </tbody></table></div>
          <p v-else class="muted">本月暂无已登记收益事件或资产快照。</p>
        </section>
        <section class="panel"><h2>资产变化趋势（人民币）</h2><p class="muted">仅展示已成功生成的历史快照；不插值、不补造缺失日期。</p><svg v-if="!hideAmounts&&snapshotPoints" class="trend-chart" viewBox="0 0 800 220" role="img" aria-label="资产历史变化折线图"><line x1="40" y1="180" x2="760" y2="180" stroke="#dbe3ec"/><polyline :points="snapshotPoints" fill="none" stroke="#376b91" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg><p v-else class="muted">{{hideAmounts?'金额已隐藏':'至少需要两条有效快照才能绘制趋势。'}}</p></section>
        <details class="panel consolidated-details">
          <summary>组合收益率</summary>
        <section class="panel"><div class="panel-heading"><span>统计周期</span><select v-model="returnsPeriod" @change="changeReturnsPeriod"><option value="ytd">今年以来</option><option value="1y">近一年</option><option value="all">全部历史</option></select></div>
          <template v-if="returnsData?.available">
            <div class="summary-grid return-grid"><article class="summary-card"><span>Modified Dietz 收益率</span><strong>{{returnsData.modified_dietz_pct===null?'—':returnsData.modified_dietz_pct+'%'}}</strong><small>资金流加权估算，非严格日频 TWRR</small></article><article class="summary-card"><span>XIRR 资金加权年化收益率</span><strong>{{returnsData.xirr_pct===null?'—':returnsData.xirr_pct+'%'}}</strong><small>根据外部现金流日期估算年化回报</small></article><article class="summary-card"><span>区间净外部资金流</span><strong>{{amount(returnsData.external_flows)}}</strong><small>{{returnsData.flow_count}} 笔外部流水</small></article></div>
            <div class="table-wrap"><table><tbody><tr><th>起始估值日</th><td>{{returnsData.start_day}}</td><th>结束估值日</th><td>{{returnsData.end_day}}</td></tr><tr><th>期初资产</th><td>{{amount(returnsData.beginning_value)}}</td><th>期末资产</th><td>{{amount(returnsData.ending_value)}}</td></tr></tbody></table></div>
            <p class="footnote">{{returnsData.note}}</p>
          </template>
          <p v-else class="muted">{{returnsData?.reason||'正在计算收益率…'}}</p>
        </section>
        </details>
        <details class="panel consolidated-details">
          <summary>历史交易及分红收益</summary>
        <template v-if="performance">
          <section class="panel">
            <div class="panel-heading"><h2>已实现交易盈亏</h2><span class="muted">全部历史 · 原币种</span></div>
            <div v-if="performance.realized.length" class="table-wrap"><table><thead><tr><th>币种</th><th>卖出笔数</th><th>已实现盈亏</th></tr></thead><tbody><tr v-for="x in performance.realized" :key="x.currency"><td>{{x.currency}}</td><td>{{x.count}}</td><td :class="pnlClass(x.amount)">{{amount(x.amount)}}</td></tr></tbody></table></div>
            <p v-else class="muted">暂无已登记的卖出交易。</p>
          </section>
          <section class="panel">
            <div class="panel-heading"><h2>分红收益</h2><span class="muted">全部历史 · 原币种</span></div>
            <div v-if="performance.dividends.length" class="table-wrap"><table><thead><tr><th>币种</th><th>到账笔数</th><th>税前分红</th><th>税费</th><th>净到账</th></tr></thead><tbody><tr v-for="x in performance.dividends" :key="x.currency"><td>{{x.currency}}</td><td>{{x.count}}</td><td>{{amount(x.gross)}}</td><td>{{amount(x.tax)}}</td><td :class="pnlClass(x.net)">{{amount(x.net)}}</td></tr></tbody></table></div>
            <p v-else class="muted">暂无已登记的分红到账记录。</p>
          </section>
          <section class="panel">
            <h2>每月分红净到账</h2>
            <div v-if="performance.monthly_dividends.length" class="table-wrap"><table><thead><tr><th>月份</th><th>币种</th><th>净到账</th></tr></thead><tbody><tr v-for="x in performance.monthly_dividends" :key="x.month+'-'+x.currency"><td>{{x.month}}</td><td>{{x.currency}}</td><td :class="pnlClass(x.net)">{{amount(x.net)}}</td></tr></tbody></table></div>
            <p v-else class="muted">暂无月度分红记录。</p>
          </section>
        </template>
        <p v-else-if="!loading&&!message" class="muted">暂无可用收益数据。</p>
        </details>
      </template>

      <template v-else-if="page==='账户管理'">
        <section class="panel"><div class="panel-heading"><h2>账户概览</h2><span class="muted">账户由资产管理中的账户名称自动归集</span></div><div class="account-grid">
          <article v-for="x in accounts" :key="x.name" class="account-card"><b>{{x.name}}</b><strong>{{x.complete?amount(x.total_cny)+' CNY':'估值不完整'}}</strong><small>{{x.assets}} 项资产 · {{x.cash_assets}} 个现金账户</small><div v-for="cash in x.cash" :key="cash.id" class="cash-line"><span>{{cash.name}} · {{cash.currency}}</span><b>{{amount(cash.balance)}}</b></div></article>
        </div></section>
        <section class="panel"><h2>账户与现金账户说明</h2><p class="muted">新增资产时填写相同的账户名称，即可归入同一账户。证券买卖和分红会自动更新同账户、同币种的现金资产。请先为每个证券账户建立对应币种的现金资产，才能登记交易。</p><button @click="go('资产管理')">前往资产管理</button></section>
      </template>


      <template v-else-if="page==='资金变动'">
        <section class="panel">
          <div class="panel-heading"><h2>登记资金变动</h2><span class="muted">录入、修改和删除都会留下审计记录</span></div>
          <p class="muted">这里只记录真实资金操作和人为修改的金额；股票、基金、黄金及数字货币的行情价格涨跌不会生成资金变动记录。</p>
          <nav class="fund-entry-tabs" aria-label="资金变动类型">
            <button type="button" :class="{active:fundEntryTab==='证券交易'}" @click="fundEntryTab='证券交易'">证券交易</button>
            <button type="button" :class="{active:fundEntryTab==='账户划转'}" @click="fundEntryTab='账户划转'">账户内部划转</button>
            <button type="button" :class="{active:fundEntryTab==='外部资金'}" @click="fundEntryTab='外部资金'">外部资金录入</button>
          </nav>
          <form v-if="fundEntryTab==='证券交易'" class="form-grid" @submit.prevent="saveTrade">
            <label>证券资产<select v-model="tradeForm.asset_id" required><option v-for="x in assets.filter(a=>['CN','HK','US'].includes(a.market))" :key="x.id" :value="x.id">{{x.account}} · {{x.name}}（{{x.symbol}}）</option></select></label>
            <label>交易日期<input v-model="tradeForm.day" type="date" required></label>
            <label>方向<select v-model="tradeForm.side"><option value="BUY">买入</option><option value="SELL">卖出</option></select></label>
            <label>成交数量<input v-model="tradeForm.quantity" inputmode="decimal" required></label>
            <label>成交单价<input v-model="tradeForm.price" inputmode="decimal" required></label>
            <label>手续费<input v-model="tradeForm.fee" inputmode="decimal" required></label>
            <label class="wide">备注<input v-model="tradeForm.note" maxlength="200"></label>
            <div class="form-actions"><button>登记证券交易</button></div>
          </form>
          <form v-else-if="fundEntryTab==='账户划转'" class="form-grid" @submit.prevent="saveTransfer">
            <label>转出账户<select v-model="transferForm.from_asset_id" required><option value="">请选择</option><option v-for="x in assets.filter(a=>a.market==='CASH'&&a.asset_type!=='负债')" :key="x.id" :value="x.id">{{x.account}} · {{x.name}}（{{x.currency}} {{amount(x.quantity)}}）</option></select></label>
            <label>转入账户<select v-model="transferForm.to_asset_id" required><option value="">请选择</option><option v-for="x in assets.filter(a=>a.market==='CASH'&&a.asset_type!=='负债'&&a.currency===assets.find(z=>z.id===transferForm.from_asset_id)?.currency&&a.id!==transferForm.from_asset_id)" :key="x.id" :value="x.id">{{x.account}} · {{x.name}}（{{x.currency}}）</option></select></label>
            <label>日期<input v-model="transferForm.day" type="date" required></label>
            <label>划转金额<input v-model="transferForm.amount" inputmode="decimal" required></label>
            <label>手续费<input v-model="transferForm.fee" inputmode="decimal" required></label>
            <label class="wide">备注<input v-model="transferForm.note" maxlength="200"></label>
            <div class="form-actions"><button>确认账户划转</button></div>
          </form>
          <form v-else class="form-grid" @submit.prevent="saveFlow">
            <label>日期<input v-model="flowForm.day" type="date" required></label>
            <label>人民币金额<input v-model="flowForm.amount" inputmode="decimal" required placeholder="正数为外部转入，负数为外部转出"></label>
            <label class="wide">备注<input v-model="flowForm.note" maxlength="200" placeholder="例如新增本金、取出生活费"></label>
            <div class="form-actions"><button>保存外部资金变动</button></div>
          </form>
        </section>
        <section class="panel">
          <div class="panel-heading"><h2>资金变动记录</h2><button class="secondary" @click="loadFundChangeData" :disabled="loading">刷新记录</button></div>
          <p class="muted">记录新增、手动金额调整、删除、证券买卖、账户划转、现金分红和外部入金/出金。删除会追加一条新记录，不会抹掉原始审计历史。</p>
          <div class="table-wrap"><table><thead><tr><th>业务日期</th><th>操作时间</th><th>操作</th><th>类型</th><th>资产 / 账户</th><th>金额变动</th><th>变动前 → 变动后</th><th>说明</th><th>操作</th></tr></thead><tbody>
            <tr v-for="x in fundChanges" :key="x.id">
              <td>{{x.day}}</td><td>{{x.created_at}}</td><td>{{x.action}}</td><td>{{x.category}}</td><td>{{x.entity_name}}<small v-if="x.account" class="subline">{{x.account}}</small></td>
              <td :class="Number(x.amount_delta)>0?'good':Number(x.amount_delta)<0?'bad':''">{{amount(x.amount_delta)}} {{x.currency}}</td>
              <td>{{x.amount_before==null?'—':amount(x.amount_before)}} → {{x.amount_after==null?'—':amount(x.amount_after)}}</td>
              <td>{{x.description}}</td>
              <td><button v-if="canDeleteFundChange(x)" class="small danger" @click="deleteFundChange(x)">删除并冲回</button><span v-else class="muted">—</span></td>
            </tr>
            <tr v-if="!fundChanges.length"><td colspan="9" class="muted">暂无资金变动记录</td></tr>
          </tbody></table></div>
        </section>
      </template>

      <template v-else-if="page==='分红记录'">
        <section class="panel"><h2>登记现金分红</h2><p class="muted">记录税前分红、税费和税后到账。登记后自动增加同账户、同币种的现金余额，不改变证券持仓数量。</p>
          <form class="form-grid" @submit.prevent="saveDividend">
            <label>证券资产<select v-model="dividendForm.asset_id" required><option v-for="x in assets.filter(a=>['CN','HK','US'].includes(a.market))" :key="x.id" :value="x.id">{{x.name}} · {{x.symbol}}</option></select></label>
            <label>到账日期<input v-model="dividendForm.day" type="date" required></label>
            <label>税前分红金额<input v-model="dividendForm.gross_amount" inputmode="decimal" required></label>
            <label>税费<input v-model="dividendForm.tax_amount" inputmode="decimal" required></label>
            <label class="wide">备注<input v-model="dividendForm.note" maxlength="200" placeholder="例如每股派息、派息批次"></label>
            <div class="form-actions"><button>登记分红</button></div>
          </form>
        </section>
        <section class="panel"><h2>分红历史（最近 2000 笔）</h2><div class="table-wrap"><table><thead><tr><th>到账日期</th><th>资产</th><th>币种</th><th>税前金额</th><th>税费</th><th>税后到账</th><th>备注</th></tr></thead><tbody>
          <tr v-for="x in dividends" :key="x.id"><td>{{x.day}}</td><td>{{x.asset_name}}（{{x.symbol}}）</td><td>{{x.currency}}</td><td>{{amount(x.gross_amount)}}</td><td>{{amount(x.tax_amount)}}</td><td>{{amount(x.net_amount)}}</td><td>{{x.note}}</td></tr>
        </tbody></table></div></section>
        <details class="panel consolidated-details">
          <summary>分红计划</summary>
        <section class="panel"><h2>登记预期分红</h2><p class="muted">当前为手动登记，不会自动推断上市公司公告。预计税前金额按登记时持仓数量 × 每股分红计算；实际到账请到「分红记录」单独登记，避免预估金额计入现金。</p>
          <form class="form-grid" @submit.prevent="saveDividendEvent">
            <label>证券资产<select v-model="dividendEventForm.asset_id" required><option value="">请选择</option><option v-for="x in assets.filter(a=>['CN','HK','US'].includes(a.market))" :key="x.id" :value="x.id">{{x.name}} · {{x.symbol}}（{{quantityText(x.quantity)}}股）</option></select></label>
            <label>除权日<input v-model="dividendEventForm.ex_date" type="date" required></label>
            <label>预计派息日<input v-model="dividendEventForm.pay_date" type="date" required></label>
            <label>每股税前分红<input v-model="dividendEventForm.per_share" inputmode="decimal" required placeholder="例如 0.82"></label>
            <label class="wide">备注<input v-model="dividendEventForm.note" maxlength="200" placeholder="公告来源、币种说明等"></label>
            <div class="form-actions"><button>登记分红计划</button></div>
          </form>
        </section>
        <section class="panel"><h2>分红计划列表</h2><div class="table-wrap"><table><thead><tr><th>证券</th><th>除权日</th><th>预计派息日</th><th>每股分红</th><th>登记股数</th><th>预计税前金额</th><th>币种</th><th>状态</th><th>备注</th><th>操作</th></tr></thead><tbody>
          <tr v-for="x in dividendEvents" :key="x.id"><td>{{x.asset_name}}（{{x.symbol}}）</td><td>{{x.ex_date}}</td><td>{{x.pay_date}}</td><td>{{amount(x.per_share)}}</td><td>{{x.expected_shares}}</td><td>{{amount(x.expected_gross)}}</td><td>{{x.currency}}</td><td>{{x.status==='planned'?'待派息':x.status==='paid'?'已派息':'已取消'}}</td><td>{{x.note}}</td><td><button v-if="x.status==='planned'" class="small" @click="setDividendEventStatus(x,'paid')">标记已派息</button><button v-if="x.status==='planned'" class="small danger" @click="setDividendEventStatus(x,'cancelled')">取消</button></td></tr>
        </tbody></table></div></section>
        </details>
      </template>

      <template v-else-if="page==='数据源管理'">
        <section class="panel"><div class="panel-heading"><h2>行情数据源配置</h2><button @click="loadPage" :disabled="loading">刷新配置</button></div>
          <p class="muted">默认接口地址沿用当前版本。可调整 HTTPS 接口地址、启用状态和优先级。优先级数字越小越优先；修改后只影响后续行情采集，不会覆盖已有历史报价。Alpaca 密钥仍由服务器环境变量保管，不在网页展示，且只允许官方域名。接口模板支持 {symbol}、{sina_symbol}、{yahoo_symbol}、{secid}、{market}、{currency} 变量；适配器类型固定，不能仅靠改 URL 变成任意数据格式。</p>
          <div v-for="item in sourceConfigs" :key="item.id" class="source-config-card">
            <div class="source-config-head"><div><b>{{item.name}}</b><small>{{item.market}} · {{item.adapter}} · {{item.id}}</small></div><label class="source-enabled"><input v-model="item.enabled" type="checkbox" :true-value="1" :false-value="0"> 启用</label></div>
            <label class="source-url-label">接口地址模板<input v-model.trim="item.url_template" type="url" maxlength="600" spellcheck="false"></label>
            <div class="source-config-actions"><label>优先级<input v-model.number="item.priority" type="number" min="1" max="999"></label><button @click="saveSourceConfig(item)">保存配置</button><button class="secondary" @click="testSourceConfig(item)">测试接口</button></div>
            <div class="source-status">
              <span>最近测试：<b :class="item.last_ok===null?'muted':item.last_ok?'good':'bad'">{{item.last_ok===null?'尚无记录':item.last_ok?'成功':'失败'}}</b></span>
              <span v-if="item.last_test_at">时间：{{item.last_test_at}}</span>
              <span v-if="item.last_detail">{{item.last_detail}}</span>
            </div>
            <div v-if="sourceTestResults[item.id]" class="source-test-result">
              <span v-if="sourceTestResults[item.id].loading">正在测试…</span>
              <template v-else><b :class="sourceTestResults[item.id].ok?'good':'bad'">{{sourceTestResults[item.id].ok?'测试成功':'测试失败'}}</b><span v-if="sourceTestResults[item.id].quote">价格：{{amount(sourceTestResults[item.id].quote.price)}} {{sourceTestResults[item.id].quote.currency}} · 报价时间：{{sourceTestResults[item.id].quote.quoted_at}} · {{sourceTestResults[item.id].ms}}ms</span><span v-else>{{sourceTestResults[item.id].error}}</span></template>
            </div>
          </div>
        </section>
        <section class="panel"><h2>数据源使用说明</h2><ul class="source-notes"><li>每个市场分别配置数据源，A股、港股、美股和汇率互不混用。</li><li>采集时会保存每个成功数据源的独立报价；优先使用报价时间更新的数据；多个来源报价时间相差不超过15分钟时，按优先级选择（数字越小越优先）。所有成功来源的报价都会单独保存。</li><li>测试接口只验证样例证券，不会写入正式持仓价格。</li><li>如果某个数据源没有返回有效报价，会记录失败原因，不会把失败当作零价格。</li></ul></section>
      </template>

      <FamilyLedger v-else-if="page==='家庭记账'" :api="api" :hide-amounts="hideAmounts"/>
      <template v-else-if="page==='系统设置'">
        <section class="panel"><h2>年度基准</h2><form class="form-grid" @submit.prevent="saveSettings"><label>年份<input v-model="settingForm.year" type="number" min="1900" max="9999" required @change="loadAnnualSettings"></label><label>自定义年初总资产（人民币）<input v-model="settingForm.year_start" inputmode="decimal" placeholder="留空使用1月1日快照"></label><div class="form-actions"><button>保存设置</button></div></form><p class="muted">优先使用所选年份的自定义金额；清空后保存即恢复自动基准。</p><div v-if="annualSettings" class="table-wrap"><table><thead><tr><th>1月1日快照</th><th>实际采用基准</th><th>来源</th></tr></thead><tbody><tr><td>{{amount(annualSettings.snapshot)}}</td><td>{{amount(annualSettings.effective)}}</td><td>{{({custom:'自定义',snapshot:'1月1日快照',missing:'缺少基准'})[annualSettings.source]}}</td></tr></tbody></table><table v-if="annualSettings.configured.length"><thead><tr><th>已设置年份</th><th>自定义金额</th><th>操作</th></tr></thead><tbody><tr v-for="x in annualSettings.configured" :key="x.year"><td>{{x.year}}</td><td>{{amount(x.year_start)}}</td><td><button class="small" @click="settingForm.year=x.year;loadAnnualSettings()">编辑</button></td></tr></tbody></table></div></section>
        <section class="panel"><h2>数据备份</h2><p class="muted">导出当前资产、行情、快照、流水及设置 JSON。</p><button @click="exportBackup">导出 JSON 备份</button></section>
      </template>
    </main>
  </div>
</template>

<style scoped>
.consolidated-details>summary{cursor:pointer;font-weight:650;padding:3px 0}.consolidated-details[open]>summary{margin-bottom:14px}.consolidated-details>.panel{margin:10px 0 0;box-shadow:none}
.section-tabs{display:flex;align-items:center;gap:8px;overflow-x:auto;padding:4px 0 12px;margin:0 0 14px;border-bottom:1px solid rgba(120,140,160,.25);scrollbar-width:thin}
.section-tabs button{flex:0 0 auto;white-space:nowrap;background:transparent;color:inherit;border:1px solid transparent;border-radius:7px;padding:9px 15px;font-weight:500;opacity:.78}
.section-tabs button.active{background:#385671;color:#fff;border-color:#385671;opacity:1;font-weight:600}
.section-tabs button:hover:not(.active){border-color:rgba(120,140,160,.4);opacity:1}
@media(max-width:760px){.section-tabs{gap:5px;margin-bottom:10px;padding-bottom:8px}.section-tabs button{padding:8px 12px}}
</style>

<style scoped>
.account-overview-button{text-align:left;color:inherit;cursor:pointer;background:transparent;white-space:normal;min-width:0}.account-overview-button:hover{border-color:#6687a5}.account-detail{border:1px solid rgba(120,140,160,.25);border-radius:9px;margin-top:10px;overflow:hidden}.account-detail-head{display:flex;align-items:center;gap:8px;padding:6px 10px}.account-disclosure{display:flex;align-items:center;gap:12px;flex:1;min-width:0;text-align:left;background:transparent;color:inherit;padding:10px 2px}.account-disclosure strong{margin-left:auto;white-space:nowrap}.account-disclosure small{opacity:.7}.account-actions{display:flex;gap:6px}.account-detail .table-wrap{padding:0 10px 10px}@media(max-width:760px){.account-disclosure{flex-wrap:wrap;gap:6px}.account-disclosure strong{margin-left:0}.account-detail-head{flex-wrap:wrap}.account-actions{flex-wrap:wrap}}
</style>

<style scoped>
.fund-entry-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 18px;padding-bottom:12px;border-bottom:1px solid rgba(120,140,160,.25)}
.fund-entry-tabs button{background:transparent;color:inherit;border:1px solid rgba(120,140,160,.35);border-radius:7px;padding:9px 15px}
.fund-entry-tabs button.active{background:#385671;color:#fff;border-color:#385671}
.subline{display:block;opacity:.7;margin-top:3px}
</style>

