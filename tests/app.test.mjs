import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { estimate, offerPlan, quantile, S } from '../app/js/estimate.js';
import { transferDuty, legalFee, stampDuty, instalment, loanFor, upfront, epfAllowed } from '../app/js/money.js';
import { advise, assess, highestFit, maxPrice, monthsTo } from '../app/js/advice.js';
import { capCost, helpFor, interestRelief } from '../app/js/help.js';
import { addMonths, planSteps, sharesToSell } from '../app/js/plan.js';
import { readFileSync } from 'node:fs';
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
  const b = { income: 7000, debts: 800, early: 70000, dsr: 40, rate: 4, years: 35, loanPct: 90, extras: 10000, firstHome: true, year: 2027 };
  const m = maxPrice(b); assert.ok(m.max > 0); assert.ok(upfront(m.max, b).total <= 70000); assert.ok(instalment(m.max * 0.9, 4, 35) <= 2000.01);
  assert.equal(quantile([1, 2, 3], 0.5), 2);
});

test('the budget changes the advice', () => {
  const e = { low: 440000, mid: 500000, high: 560000 }, base = { debts: 0, dsr: 40, rate: 4, years: 35, loanPct: 90, extras: 10000, firstHome: true, year: 2027 };
  const rich = { ...base, income: 15000, early: 200000 }, poor = { ...base, income: 3000, early: 200000 }, noCash = { ...base, income: 15000, early: 30000 };
  assert.equal(advise(e, 500000, null).call, 'price');
  assert.equal(advise(e, 500000, rich).call, 'go');
  assert.equal(advise(e, 620000, rich).call, 'haggle');
  assert.equal(advise(e, 300000, rich).call, 'careful');
  for (const b of [poor, noCash]) { const d = advise(e, 500000, b); assert.equal(d.call, 'over'); assert.equal(d.plan, null); }
  assert.ok(advise(e, 500000, poor).need.over > 0 && advise(e, 500000, poor).need.short === 0);
  assert.ok(advise(e, 500000, noCash).need.short > 0 && advise(e, 500000, noCash).need.over === 0);
  assert.equal(advise(e, 500000, { ...base, income: 5000, early: 200000 }).call, 'tight');
  const low = advise(e, 600000, { ...base, income: 4700, early: 200000 });
  assert.equal(low.call, 'lowonly'); assert.ok(low.plan.limited && low.plan.open <= low.plan.aim && low.plan.aim <= low.plan.stop && low.plan.stop < 500000);
  assert.ok(assess(low.plan.stop, { ...base, income: 4700, early: 200000 }).fits);
  assert.equal(highestFit(500000, rich), 500000);
});

// Made-up buyer, in round numbers.
const buyer = { age: 30, job: 'salary', joint: false, citizen: true, neverOwned: true, firstHome: true, penang: true, income: 8000, gross: 10000, debts: 0, spend: 2000, saveMonthly: 1000, cash: 50000, fds: [], fd: 50000, sharesNet: 50000,
  early: 150000, epf: 40000, when: 3, year: 2027, extras: 10000, months: 6, dsr: 40, rate: 4, loanPct: 'auto', years: 35 };
const get = (price, b, id) => helpFor(price, b).find((h) => h.id === id);

test('the emergency fund and EPF timing change what fits', () => {
  const a = assess(400000, buyer);
  assert.equal(a.loanPct, 90); assert.ok(a.fits); assert.equal(Math.round(a.keep), Math.round(6 * (2000 + a.monthly)));
  assert.ok(Math.abs(a.left - (150000 + 40000 - a.keep - a.cash)) < 1);
  // The same total, but too much of it in EPF, which pays only after signing.
  const late = assess(400000, { ...buyer, early: 60000, epf: 130000 });
  assert.ok(!late.fitsCash && late.short > 0);
  const costly = assess(400000, { ...buyer, spend: 7000 }); assert.ok(costly.bySpend && !costly.fitsPay);
  assert.equal(epfAllowed(400000, 360000, 200000), 80000); assert.equal(epfAllowed(400000, 360000, 499), 0);
});
test('a bigger down payment is used only when pay is the problem', () => {
  const b = { ...buyer, income: 4500, early: 400000 }, a = assess(500000, b);
  assert.ok(a.fits && a.loanPct < 90); assert.ok(!assess(500000, { ...b, loanPct: 90 }).fits);
  assert.ok(maxPrice(b).max > maxPrice({ ...b, loanPct: 90 }).max);
  assert.equal(monthsTo(300000, buyer, 1000), 0);
  assert.ok(monthsTo(400000, { ...buyer, early: 60000, epf: 0 }, 1000) > 0); assert.equal(monthsTo(3000000, buyer, 1000), null);
});
test('stamp duty help follows the price limits and signing year', () => {
  assert.deepEqual([get(500000, buyer, 'stamp').status, get(500000, buyer, 'stamp').worth], ['yes', 11250]);
  assert.equal(get(600000, buyer, 'stamp').status, 'maybe'); assert.equal(get(600000, { ...buyer, year: 2026 }, 'stamp').status, 'no');
  assert.equal(get(750001, buyer, 'stamp').status, 'no'); assert.equal(get(400000, { ...buyer, year: 2028 }, 'stamp').status, 'maybe');
  assert.equal(get(400000, { ...buyer, year: 2031 }, 'stamp').status, 'no');
  assert.equal(get(400000, { ...buyer, neverOwned: false, firstHome: false }, 'stamp').status, 'no');
  // LHDN's published example for the transfer: RM3,750 on RM750,000.
  assert.equal(stampDuty(750000, 675000, { firstHome: true, year: 2027 }).transfer, 3750);
});
test('tax relief depends on pay, price and date', () => {
  // Taxed on 104,000 a year: the first 4,000 of relief at 24%, the next 3,000 at 18%.
  assert.equal(Math.round(interestRelief(500000, 450000, buyer).saved), 4500);
  assert.equal(get(500000, { ...buyer, year: 2028 }, 'tax').status, 'no'); assert.equal(get(500000, { ...buyer, gross: 0 }, 'tax').status, 'ask');
  assert.equal(get(500000, { ...buyer, gross: 1200 }, 'tax').status, 'no'); assert.equal(interestRelief(800000, 700000, buyer).cap, 0);
});
test('loan guarantees and Penang homes follow their pay limits', () => {
  assert.equal(get(400000, buyer, 'cagamas').status, 'maybe'); assert.equal(get(400000, { ...buyer, gross: 15001 }, 'cagamas').status, 'no');
  assert.equal(get(510000, buyer, 'sjkp').status, 'no'); assert.equal(get(490000, { ...buyer, gross: 2500 }, 'sjkp').status, 'no');
  assert.match(get(400000, buyer, 'mutiaraku').short, /300,000|400,000/); assert.equal(get(400000, { ...buyer, penang: false }, 'mutiaraku').status, 'no');
  assert.equal(get(400000, { ...buyer, epf: 0 }, 'epf').status, 'ask'); assert.equal(get(400000, { ...buyer, age: 56 }, 'epf').status, 'no');
  for (const h of helpFor(400000, buyer)) assert.ok(h.ends && h.ask && h.src.length && h.short && h.why);
});
test('the cost of being just above a limit', () => {
  assert.equal(capCost(500000, buyer), null); assert.equal(capCost(600000, buyer), null);
  const c = capCost(510000, buyer); assert.equal(c.cap, 500000); assert.ok(c.worst > 11000 && c.extra < c.worst);
  assert.ok(capCost(755000, buyer).extra > 15000);
});
test('the to-do list keeps deposits and shares in the right order', () => {
  const now = new Date(2027, 0, 10), b = { ...buyer, fds: [{ amount: 30000, date: new Date(2027, 1, 1) }, { amount: 20000, date: new Date(2027, 7, 1) }] };
  const t = planSteps(b, 400000, helpFor(400000, b), now); assert.deepEqual(t.map((s) => +s.at), t.map((s) => +s.at).sort((x, y) => x - y));
  const titles = t.map((s) => s.title).join('|');
  for (const x of t) for (const k of ['when', 'title', 'text']) assert.equal(typeof x[k], 'string');
  assert.ok(t.every((x) => !x.link || x.link.length === 2));
  assert.match(titles, /Stop the renewal of your RM 30,000/); assert.match(titles, /Use your RM 20,000/); assert.match(titles, /EPF money/);
  const a = assess(400000, b); assert.equal(sharesToSell(a, b), Math.max(0, a.keep + a.u.signing - 100000, a.keep + a.u.total - a.epf - 100000));
  assert.equal(planSteps(b, 2000000, helpFor(2000000, b), now)[0].title, 'Close the gap');
  assert.equal(addMonths(new Date(2027, 0, 31), 1).getDate(), 28);
});
test('the page cannot send details anywhere', () => {
  const html = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8'), code = ['app', 'advice', 'help', 'plan', 'money', 'estimate', 'guide'].map((f) => readFileSync(new URL(`../app/js/${f}.js`, import.meta.url), 'utf8')).join('');
  assert.match(html, /default-src 'none'.*connect-src 'self'.*form-action 'none'/);
  assert.deepEqual(code.match(/fetch\([^)]*\)/g), ["fetch('data/penang.json')"]);
  assert.doesNotMatch(code, /sendBeacon|XMLHttpRequest|WebSocket|document\.cookie/);
});
