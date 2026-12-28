import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { estimate, offerPlan, quantile, S } from '../app/js/estimate.js';
import { transferDuty, legalFee, stampDuty, instalment, loanFor, maxPrice, upfront } from '../app/js/money.js';
import { advise, assess, highestFit } from '../app/js/advice.js';
import { toRecords, pack, cleanScheme } from '../scripts/lib-napic.mjs';

const data = JSON.parse(await readFile(new URL('../app/data/penang.json', import.meta.url)));
const HEAD = 'District,Land/Parcel Area,Main Floor Area,Mukim,"Month, Year of Transaction Date",Property Type,Road Name,Scheme Name/Area,Tenure,Transaction Price  ,Unit,Unit        ,Unit Level\n';

test('reads the NAPIC file layout', () => {
  const r = toRecords(HEAD + 'Barat Daya,"1,050.5",-,12,March 2024,Flat,   ,TMN  EXAMPLE (A),Leasehold,"250,000",sq.m,-,5\nBarat Daya,50,-,12,March 2024,Shop,,X,Freehold,1,sq.m,-,1\nBarat Daya,50,-');
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].area, r[0].price, r[0].scheme, r[0].leasehold, r[0].ym], [1050.5, 250000, 'TAMAN EXAMPLE (A)', true, 2024 * 12 + 2]);
  assert.throws(() => toRecords('A,B\n1,2'), /Column missing/);
  assert.equal(cleanScheme('TMN SERI(FASA 2)'), 'TAMAN SERI (FASA 2)');
});
test('the data file does not depend on row order', () => {
  const r = toRecords(HEAD + 'Barat Daya,50,-,12,March 2024,Flat,,B,Freehold,200000,sq.m,-,5\nTimur Laut,60,-,13,April 2024,Flat,,A,Freehold,300000,sq.m,-,2');
  assert.deepEqual(pack(r, 'x'), pack([...r].reverse(), 'x'));
});
test('shipped data is sane', () => {
  assert.ok(data.sales.length > 30000);
  assert.equal(data.sales.length, data.meta.count);
  for (const s of data.sales) assert.ok(data.schemes[s[S.scheme]] && data.types[s[S.type]] && s[S.price] > 0 && s[S.area] > 0);
});
test('estimate uses only same-scheme sales when there are enough, and none from the future', () => {
  const mk = (scheme, ym, price, area = 100) => [scheme, ym, 0, 0, area, 0, price, ''];
  const d = { meta: { to: 100 }, schemes: [[0, '1', 'A'], [0, '1', 'B']], sales: [...[1, 2, 3, 4, 5].map((k) => mk(0, 95, 490000 + k * 10000 / 3)), mk(1, 95, 9e6), mk(0, 101, 9e6)] };
  const e = estimate(d, { scheme: 0, type: 0, area: 100 }, 100);
  assert.equal(e.count, 5); assert.ok(e.mid > 490000 && e.mid < 510000); assert.ok(e.low < e.mid && e.mid < e.high);
  assert.equal(estimate(d, { scheme: 0, type: 0, area: 900 }, 100), null);
});
test('offer plan is ordered and respects the asking price', () => {
  const e = { low: 440000, mid: 500000, high: 560000 };
  let p = offerPlan(e, 600000); assert.ok(p.open <= p.aim && p.aim <= p.stop && p.stop < 600000); assert.equal(p.verdict, 'high');
  p = offerPlan(e, 420000); assert.equal(p.verdict, 'low'); assert.ok(p.stop <= 420000 && p.open <= p.stop);
  assert.equal(offerPlan(e, 300000).verdict, 'suspicious'); assert.equal(offerPlan(e, 0).verdict, 'none');
});
test('duty and fees match hand sums', () => {
  assert.equal(transferDuty(500000), 9000); assert.equal(transferDuty(750000), 16500);
  assert.equal(legalFee(500000), 6250); assert.equal(legalFee(750000), 8750); assert.equal(legalFee(10000), 500);
  assert.equal(stampDuty(500000, 450000, { firstHome: true, year: 2026 }).transfer, 0);
  assert.equal(stampDuty(600000, 540000, { firstHome: true, year: 2026 }).transfer, 12000);
  assert.equal(stampDuty(600000, 540000, { firstHome: true, year: 2027 }).transfer, 1500);
  assert.equal(stampDuty(800000, 720000, { firstHome: true, year: 2027 }).transfer, 18000);
  assert.equal(stampDuty(400000, 360000, { firstHome: false, year: 2027 }).loan, 1800);
});
test('loan sums agree with each other and the highest price is affordable', () => {
  assert.ok(Math.abs(instalment(450000, 4, 35) - 1992.5) < 1);
  assert.ok(Math.abs(loanFor(instalment(300000, 4, 30), 4, 30) - 300000) < 1);
  const b = { income: 7000, debts: 800, savings: 70000, dsr: 40, rate: 4, years: 35, loanPct: 90, extras: 10000, firstHome: true, year: 2027 };
  const m = maxPrice(b); assert.ok(m.max > 0); assert.ok(upfront(m.max, b).total <= 70000); assert.ok(instalment(m.max * 0.9, 4, 35) <= 2000.01);
  assert.equal(quantile([1, 2, 3], 0.5), 2);
});

test('the budget changes the advice', () => {
  const e = { low: 440000, mid: 500000, high: 560000 }, base = { debts: 0, dsr: 40, rate: 4, years: 35, loanPct: 90, extras: 10000, firstHome: true, year: 2027 };
  const rich = { ...base, income: 15000, savings: 200000 }, poor = { ...base, income: 3000, savings: 200000 }, noCash = { ...base, income: 15000, savings: 30000 };
  assert.equal(advise(e, 500000, null).call, 'price');
  assert.equal(advise(e, 500000, rich).call, 'go');
  assert.equal(advise(e, 620000, rich).call, 'haggle');
  assert.equal(advise(e, 300000, rich).call, 'careful');
  for (const b of [poor, noCash]) { const d = advise(e, 500000, b); assert.equal(d.call, 'over'); assert.equal(d.plan, null); }
  assert.ok(advise(e, 500000, poor).need.over > 0 && advise(e, 500000, poor).need.short === 0);
  assert.ok(advise(e, 500000, noCash).need.short > 0 && advise(e, 500000, noCash).need.over === 0);
  assert.equal(advise(e, 500000, { ...base, income: 5000, savings: 200000 }).call, 'tight');
  const low = advise(e, 600000, { ...base, income: 4700, savings: 200000 });
  assert.equal(low.call, 'lowonly'); assert.ok(low.plan.limited && low.plan.open <= low.plan.aim && low.plan.aim <= low.plan.stop && low.plan.stop < 500000);
  assert.ok(assess(low.plan.stop, { ...base, income: 4700, savings: 200000 }).fits);
  assert.equal(highestFit(500000, rich), 500000);
});
