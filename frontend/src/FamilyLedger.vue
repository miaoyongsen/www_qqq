<script setup>
import {ref,onMounted,computed} from 'vue';
const props=defineProps({api:{type:Function,required:true},hideAmounts:Boolean});
const today=()=>new Date(Date.now()+28800000).toISOString().slice(0,10);
const categories=['餐饮','交通','住房','生活购物','旅游娱乐','医疗','保险','人情','工资','其他'];
const types={expense:'支出',income:'收入',refund:'退款',transfer:'转账'};
const period=ref('month'),date=ref(today()),data=ref(null),busy=ref(false),notice=ref('');
const entry=ref({day:today(),kind:'expense',category:'餐饮',amount:'',note:''});
const budget=ref({period:'month',category:'全部',amount:''});
const query=computed(()=>'?period='+period.value+'&day='+date.value);
const money=n=>props.hideAmounts?'••••••':n==null?'—':Math.round(n/100).toLocaleString('zh-CN');
let revision=0;
async function load(){const r=++revision;busy.value=true;try{const result=await props.api('family'+query.value);if(r===revision)data.value=result}catch(e){if(r===revision)notice.value=e.message}finally{if(r===revision)busy.value=false}}
async function saveEntry(){if(busy.value)return;busy.value=true;try{await props.api('family/entries','POST',entry.value);entry.value.amount='';entry.value.note='';notice.value='记账成功';await load()}catch(e){notice.value=e.message}finally{busy.value=false}}
async function saveBudget(){if(busy.value)return;busy.value=true;try{await props.api('family/budgets','POST',budget.value);period.value=budget.value.period;notice.value='预算已保存';await load()}catch(e){notice.value=e.message}finally{busy.value=false}}
async function remove(x){if(busy.value||!confirm('确认撤销该笔记录？'))return;busy.value=true;try{await props.api('family/entries/'+x.id,'DELETE');notice.value='已撤销';await load()}catch(e){notice.value=e.message}finally{busy.value=false}}
function exportReport(){window.location.assign('/api/family/report'+query.value)}
onMounted(load);
</script>
<template>
  <section class="panel">
    <div class="panel-heading"><h2>家庭账本</h2><button class="secondary" :disabled="busy" @click="exportReport">导出 CSV</button></div>
    <p class="muted">家庭账本独立统计人民币收入、支出和转账，不自动改变投资资产。预算按自然周期重复使用。</p>
    <div class="form-grid">
      <label>统计周期<select v-model="period" @change="load"><option value="week">周</option><option value="month">月</option><option value="year">年</option></select></label>
      <label>日期<input v-model="date" type="date" @change="load"></label>
    </div>
    <p v-if="notice" role="status">{{notice}}</p>
    <div v-if="data" class="family-summary">
      <div><span>收入</span><strong>¥{{money(data.totals.income)}}</strong></div>
      <div><span>净消费</span><strong>¥{{money(data.totals.expense-data.totals.refund)}}</strong></div>
      <div><span>结余</span><strong>¥{{money(data.totals.income-data.totals.expense+data.totals.refund)}}</strong></div>
    </div>
    <p v-if="data" class="muted">{{data.from}} 至 {{data.to}}</p>
  </section>
  <section class="panel">
    <h2>预算管理</h2>
    <form class="form-grid" @submit.prevent="saveBudget">
      <label>周期<select v-model="budget.period"><option value="week">每周</option><option value="month">每月</option><option value="year">每年</option></select></label>
      <label>分类<select v-model="budget.category"><option>全部</option><option v-for="c in categories" :key="c">{{c}}</option></select></label>
      <label>金额（0 删除）<input v-model="budget.amount" type="number" min="0" step=".01" required></label>
      <div class="form-actions"><button :disabled="busy">保存预算</button></div>
    </form>
    <div v-for="b in data?.budget||[]" :key="b.category" class="family-budget">
      <div><strong>{{b.category}}</strong><span :class="{'over':b.remaining<0}">剩余 ¥{{money(b.remaining)}} / ¥{{money(b.amount_cents)}}</span></div>
      <progress :value="Math.max(0,Math.min(b.used,b.amount_cents))" :max="b.amount_cents"></progress>
    </div>
    <p v-if="!data?.budget?.length" class="muted">当前周期未设置预算。</p>
  </section>
  <section class="panel">
    <h2>新增记账</h2>
    <form class="form-grid" @submit.prevent="saveEntry">
      <label>日期<input v-model="entry.day" type="date" :max="today()" required></label>
      <label>类型<select v-model="entry.kind"><option v-for="(label,key) in types" :key="key" :value="key">{{label}}</option></select></label>
      <label>分类<select v-model="entry.category"><option v-for="c in categories" :key="c">{{c}}</option></select></label>
      <label>人民币金额<input v-model="entry.amount" type="number" min=".01" step=".01" required></label>
      <label>备注<input v-model="entry.note" maxlength="200"></label>
      <div class="form-actions"><button :disabled="busy">保存记账</button></div>
    </form>
  </section>
  <section class="panel">
    <h2>收支明细</h2>
    <div class="table-wrap"><table><thead><tr><th>日期</th><th>类型</th><th>分类</th><th>金额</th><th>成员</th><th>备注</th><th>来源</th><th>操作</th></tr></thead>
    <tbody><tr v-for="x in data?.list||[]" :key="x.id"><td>{{x.day}}</td><td>{{types[x.kind]}}</td><td>{{x.category}}</td><td>{{money(x.amount_cents)}}</td><td>{{x.member}}</td><td>{{x.note}}</td><td>{{x.source==='wechat'?'微信':'网页'}}</td><td><button class="small secondary" :disabled="busy" @click="remove(x)">撤销</button></td></tr><tr v-if="!data?.list?.length"><td colspan="8">暂无记录</td></tr></tbody></table></div>
  </section>
</template>
<style scoped>
.family-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:16px 0}.family-summary>div{border:1px solid rgba(120,140,160,.3);border-radius:9px;padding:14px;display:flex;flex-direction:column;gap:8px}.family-summary strong{font-size:clamp(14px,2vw,24px);overflow-wrap:anywhere}.family-budget{margin-top:15px}.family-budget>div{display:flex;justify-content:space-between;gap:8px}.family-budget progress{width:100%;height:10px;accent-color:#3d9879}.over{color:#d24d4d}
</style>
