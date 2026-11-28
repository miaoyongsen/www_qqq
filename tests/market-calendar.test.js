import test from 'node:test';
import assert from 'node:assert/strict';
import {marketClock,quoteSession} from '../src/market-calendar.js';

test('China A-share continuous auction and lunch break use Shanghai time',()=>{
  assert.equal(marketClock('CN',Date.parse('2026-11-30T01:45:00Z')).state,'regular');
  assert.equal(marketClock('CN',Date.parse('2026-11-30T03:40:00Z')).state,'lunch_break');
  assert.equal(marketClock('CN',Date.parse('2026-11-30T06:30:00Z')).state,'regular');
});

test('Hong Kong session recognizes lunch break',()=>{
  assert.equal(marketClock('HK',Date.parse('2026-11-30T03:50:00Z')).state,'regular');
  assert.equal(marketClock('HK',Date.parse('2026-11-30T04:30:00Z')).state,'lunch_break');
  assert.equal(marketClock('HK',Date.parse('2026-11-30T05:30:00Z')).state,'regular');
});

test('US session handles premarket, regular and after-hours in winter',()=>{
  assert.equal(marketClock('US',Date.parse('2026-01-05T12:00:00Z')).state,'pre_market');
  assert.equal(marketClock('US',Date.parse('2026-01-05T15:00:00Z')).state,'regular');
  assert.equal(marketClock('US',Date.parse('2026-01-05T22:00:00Z')).state,'after_hours');
});

test('US session uses daylight-saving timezone automatically',()=>{
  assert.equal(marketClock('US',Date.parse('2026-07-06T13:30:00Z')).state,'regular');
});

test('weekends are not classified as regular sessions',()=>{
  assert.equal(marketClock('CN',Date.parse('2026-11-29T02:00:00Z')).state,'weekend');
  assert.equal(marketClock('US',Date.parse('2026-11-29T15:00:00Z')).state,'weekend');
});

test('quote session derives from the quote timestamp, not current time',()=>{
  assert.equal(quoteSession('US','2026-01-05T12:00:00Z'),'pre_market');
  assert.equal(quoteSession('US','2026-01-05T15:00:00Z'),'regular_market');
  assert.equal(quoteSession('US','2026-01-05T22:00:00Z'),'after_hours');
  assert.equal(quoteSession('FX','2026-01-05T00:00:00Z'),'daily_reference');
});
