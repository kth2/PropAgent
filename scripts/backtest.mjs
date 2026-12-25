// How close does the estimate get? Hide each recent sale, estimate it from older sales only, compare.
import { readFile } from 'node:fs/promises';
import { estimate, median, quantile, SIZE_POWER, isHighRise, S } from '../app/js/estimate.js';
const data = JSON.parse(await readFile(new URL('../app/data/penang.json', import.meta.url)));
const from = data.meta.to - 11;
const tests = data.sales.filter((s) => s[S.ym] >= from);
export function run() {
  const res = [];
  for (const t of tests) {
    const e = estimate(data, { scheme: t[S.scheme], type: t[S.type], area: t[S.area], floor: t[S.floor] }, t[S.ym] - 1);
    res.push(e ? { grade: e.grade, high: isHighRise(t[S.type]), err: Math.abs(e.mid / t[S.price] - 1), bias: e.mid / t[S.price] - 1, inside: t[S.price] >= e.low && t[S.price] <= e.high } : { grade: 'none' });
  }
  return res;
}
const show = (name, r) => r.length && console.log(name.padEnd(14), 'n', String(r.length).padStart(5), ' typical miss', (median(r.map((x) => x.err)) * 100).toFixed(1) + '%', ' 80% within', (quantile(r.map((x) => x.err), 0.8) * 100).toFixed(0) + '%', ' bias', (median(r.map((x) => x.bias)) * 100).toFixed(1) + '%', ' inside range', (r.filter((x) => x.inside).length / r.length * 100).toFixed(0) + '%');
if (process.argv.includes('--tune')) for (const p of [0, 0.2, 0.4, 0.6, 0.8, 1]) { SIZE_POWER.high = SIZE_POWER.landed = p; const r = run(); show('high ' + p, r.filter((x) => x.high && x.err >= 0)); show('landed ' + p, r.filter((x) => x.high === false)); }
else { const r = run(); console.log(`sales tested: ${r.length}, no estimate: ${r.filter((x) => x.grade === 'none').length}`); for (const g of ['good', 'fair', 'weak']) show(g, r.filter((x) => x.grade === g)); show('high-rise', r.filter((x) => x.high)); show('landed', r.filter((x) => x.high === false)); }
