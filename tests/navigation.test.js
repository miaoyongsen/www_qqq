import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../frontend/src/App.vue', import.meta.url), 'utf8');

test('every menu page has a corresponding render branch', () => {
  const menu = app.match(/const menus = \[([\s\S]*?)\n\];/);
  assert.ok(menu, 'menu configuration must exist');
  const pages = [...menu[1].matchAll(/pages:\[([^\]]+)\]/g)]
    .flatMap(([, list]) => [...list.matchAll(/'([^']+)'/g)].map(([, page]) => page));
  assert.ok(pages.length > 0);
  for (const page of pages) {
    assert.ok(
      [...app.matchAll(/<template\s+v-(?:else-)?if="([^"]+)"/g)]
        .some(([, condition]) => condition.includes("page==='" + page + "'")),
      'Missing render branch for menu page: ' + page
    );
  }
});

test('performance page displays overview and separately recorded returns', () => {
  const start = app.indexOf('<template v-else-if="page===\'收益分析\'">');
  const end = app.indexOf('<template v-else-if="page===\'账户管理\'">', start);
  assert.ok(start >= 0 && end > start);
  const view = app.slice(start, end);
  for (const field of ['performanceOverview.daily', 'performanceOverview.yearly', 'performance.realized', 'performance.dividends', 'performance.monthly_dividends']) {
    assert.ok(view.includes(field), 'Missing performance field: ' + field);
  }
  assert.match(app, /page\.value==='收益分析'[\s\S]*?api\('overview'\)[\s\S]*?api\('performance'\)/);
});

test('navigation exposes only five main menus and consolidated page locations', () => {
  const menu = app.match(/const menus = \[([\s\S]*?)\n\];/);
  const actual = [...menu[1].matchAll(/name:'([^']+)',pages:\[([^\]]+)\]/g)].map(([,name,list])=>[name,[...list.matchAll(/'([^']+)'/g)].map(([,page])=>page)]);
  assert.deepEqual(actual, [
    ['资产总览',['资产总览']], ['资产管理',['资产管理']], ['资金变动',['资金变动']],
    ['收益分析',['收益分析']],
    ['系统设置',['系统设置','数据源管理','分红记录']]
  ]);
});
test('unified returns page retains snapshot actions and monthly event fields', () => {
  const start=app.indexOf('<template v-else-if="page===\'收益分析\'">');
  const end=app.indexOf('<template v-else-if="page===\'账户管理\'">',start);
  const view=app.slice(start,end);
  for(const field of ['每日收益与资产快照','returnsCalendar','x.snapshot','x.daily_pnl','x.snapshot_detail','x.realized','x.dividends','x.flows','makeSnapshot','deleteSnapshot(x.day)','calendarMonth','snapshotPoints','returnsData'])assert.ok(view.includes(field),field);
  for(const page of ['收益日历','收益率分析','资产快照','资产配置分析','分红计划'])assert.ok(!app.includes("page==='"+page+"'"),page+' must not have a standalone render branch');
});

test('home displays market quotes and two real portfolio charts without market management pages', () => {
  const start=app.indexOf('<template v-if="page===\'资产总览\'||page===\'账户汇总\'">');
  const end=app.indexOf('<template v-else-if="page===\'资产管理\'">',start);
  const view=app.slice(start,end);
  for(const field of ['dashboardMarkets','monthlyPnl','dashAssetChart','dashPnlChart','dashboardRange','quoteDateLabel','marketPrice'])assert.ok(view.includes(field),field);
  for(const page of ['行情中心','交易日历','行情日志'])assert.ok(!app.includes("page==='"+page+"'"),page+' must not have a standalone page');
  assert.ok(app.includes("api('dashboard')"));
});
