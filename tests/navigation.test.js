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
  const end = app.indexOf('<template v-else-if="page===\'收益日历\'">', start);
  assert.ok(start >= 0 && end > start);
  const view = app.slice(start, end);
  for (const field of ['performanceOverview.daily', 'performanceOverview.yearly', 'performance.realized', 'performance.dividends', 'performance.monthly_dividends']) {
    assert.ok(view.includes(field), 'Missing performance field: ' + field);
  }
  assert.match(app, /page\.value==='收益分析'[^\n]*api\('overview'\)[^\n]*api\('performance'\)/);
});
