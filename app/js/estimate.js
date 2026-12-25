// Price estimate and offer plan. Pure functions: no page, no network.
// A sale is [scheme, month, type, leasehold, area m2, floor area m2, price, level].
export const S = { scheme: 0, ym: 1, type: 2, lease: 3, area: 4, floor: 5, price: 6, level: 7 };
export const isHighRise = (type) => type <= 2;

export function quantile(values, q) {
  if (!values.length) return NaN;
  const v = [...values].sort((a, b) => a - b), i = (v.length - 1) * q, lo = Math.floor(i);
  return v[lo] + (v[Math.min(lo + 1, v.length - 1)] - v[lo]) * (i - lo);
}
export const median = (v) => quantile(v, 0.5);

// Bigger homes cost more, but not in proportion. The powers were picked by the back-test in scripts/backtest.mjs.
export const SIZE_POWER = { high: 0.8, landed: 0.6 };

export const TYPICAL_MISS = 0.12;

const STEPS = [
  { near: true, size: 0.15, months: 24, min: 5, grade: 'good' },
  { near: true, size: 0.3, months: 36, min: 5, grade: 'fair' },
  { near: true, size: 0.4, months: 72, min: 4, grade: 'weak' },
  { near: false, size: 0.25, months: 24, min: 8, grade: 'weak' },
];

// target: { scheme, type, area, floor? }, now: month number of the newest data
export function findComparables(data, target, now) {
  const [district, mukim] = data.schemes[target.scheme];
  const high = isHighRise(target.type);
  for (const [i, st] of STEPS.entries()) {
    const list = data.sales.filter((s) => {
      if (s[S.type] !== target.type || s[S.ym] > now || s[S.ym] <= now - st.months) return false;
      if (st.near) { if (s[S.scheme] !== target.scheme) return false; } else { const o = data.schemes[s[S.scheme]]; if (o[0] !== district || o[1] !== mukim) return false; }
      if (Math.abs(s[S.area] / target.area - 1) > st.size) return false;
      if (!high && target.floor && s[S.floor] && Math.abs(s[S.floor] / target.floor - 1) > st.size + 0.15) return false;
      return true;
    });
    if (list.length >= st.min) return { list, step: i, ...st };
  }
  return null;
}

export function estimate(data, target, now = data.meta.to) {
  const c = findComparables(data, target, now);
  if (!c) return null;
  const pow = isHighRise(target.type) ? SIZE_POWER.high : SIZE_POWER.landed;
  const adj = c.list.map((s) => s[S.price] * (target.area / s[S.area]) ** pow);
  const mid = median(adj);
  // The middle half of the sales, but never narrower than the typical miss found by the back-test.
  const low = Math.min(quantile(adj, 0.25), mid * (1 - TYPICAL_MISS)), high = Math.max(quantile(adj, 0.75), mid * (1 + TYPICAL_MISS));
  const spread = (high - low) / mid;
  const grade = c.grade === 'good' && spread > 0.35 ? 'fair' : c.grade;
  return { low, mid, high, spread, grade, sameScheme: c.near, months: c.months, size: c.size, count: c.list.length, sales: c.list };
}

const step = (v) => (v < 300000 ? 1000 : v < 1000000 ? 5000 : 10000);
export const roundTo = (v, how = Math.round) => how(v / step(v)) * step(v);

// Where to start, what to aim for, when to stop.
// open: the lower end of the range. aim: the middle. stop: a little above the middle, and never above
// the asking price or the buyer's own limit.
export function offerPlan(est, asking, limit = Infinity) {
  const cap = Math.min(asking || Infinity, limit || Infinity);
  const stop = Math.min(roundTo(est.mid * 1.03, Math.floor), cap);
  const aim = Math.min(roundTo(est.mid, Math.floor), stop);
  const open = Math.min(roundTo(est.low, Math.floor), aim);
  const gap = asking ? asking / est.mid - 1 : null;
  let verdict = 'none';
  if (asking) verdict = asking < est.low * 0.9 ? 'suspicious' : asking < est.low ? 'low' : asking <= est.mid * 1.03 ? 'fair' : asking <= est.high ? 'upper' : 'high';
  return { open, aim, stop, gap, verdict, limited: limit < est.mid * 1.03 && limit < (asking || Infinity), far: asking ? open < asking * 0.8 : false };
}
