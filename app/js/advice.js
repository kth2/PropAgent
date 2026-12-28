// Puts the price estimate and the buyer's own budget together into one recommendation. Pure functions.
import { offerPlan } from './estimate.js';
import { epfAllowed, instalment, upfront } from './money.js';

// b.early: money that can be ready by signing day. b.epf: Akaun Sejahtera balance, paid out only after signing.
// b.loanPct: a share of the price, or 'auto' for the smallest down payment that fits.
export const budgetReady = (b) => b.income > 0 && b.early > 0 && b.years > 0 && b.dsr > 0;
export const LOANS = [90, 85, 80, 75, 70, 65, 60, 55, 50];

export function assessAt(price, b, loanPct) {
  const u = upfront(price, { ...b, loanPct }), monthly = instalment(u.loan, b.rate, b.years);
  // What is left for a home loan each month: the chosen share of pay, and never more than living costs leave.
  const byShare = (b.income * b.dsr) / 100, bySpend = b.spendGuess ? Infinity : b.income - (b.spend || 0), room = Math.max(0, Math.min(byShare, bySpend) - b.debts);
  const over = monthly - room, later = instalment(u.loan, b.rate + 1, b.years);
  const keep = (b.months || 0) * ((b.spend || 0) + b.debts + monthly); // emergency fund, counted with the new instalment
  const epf = epfAllowed(price, u.loan, b.epf || 0);
  const spareEarly = b.early - keep - u.signing, left = b.early + epf - keep - u.total;
  const short = Math.max(0, -left, -spareEarly), fitsPay = over <= 0.5, fitsCash = short < 0.5;
  return { price, loanPct, u, monthly, later, room, keep, epf, share: (monthly + b.debts) / b.income, cash: u.total, left, over: Math.max(0, over), short,
    fitsPay, fitsCash, fits: fitsPay && fitsCash, bySpend: bySpend < byShare, tight: fitsPay && fitsCash && later > room + 0.5 };
}
// What one price means for this buyer.
export function assess(price, b) {
  if (b.loanPct !== 'auto') return assessAt(price, b, b.loanPct);
  const first = assessAt(price, b, LOANS[0]);
  if (first.fits || !first.fitsCash) return first; // a bigger down payment only helps when pay is the problem
  for (const pct of LOANS.slice(1)) { const a = assessAt(price, b, pct); if (a.fits) return a; if (!a.fitsCash) break; }
  return first;
}

// Highest price the buyer can pay, and what stops them going higher.
export function maxPrice(b) {
  let max = 0;
  for (let p = 5000000; p > 0; p -= 5000) if (assess(p, b).fits) { max = p; break; }
  return { max, limit: assess(max + 5000, b).fitsPay ? 'cash' : 'income' };
}

// Months of saving until a price fits. 0 means now, null means saving alone will not do it within ten years.
export function monthsTo(price, b, perMonth) {
  for (let n = 0; n <= 120; n++) { if (assess(price, { ...b, early: b.early + n * perMonth }).fits) return n; if (!perMonth) break; }
  return null;
}

// The highest price, no more than `top`, that the budget allows.
export function highestFit(top, b) {
  if (assess(top, b).fits) return top;
  for (let p = Math.floor(top / 1000) * 1000; p > 0; p -= 1000) if (assess(p, b).fits) return p;
  return 0;
}

// call: over, careful, lowonly, haggle, tight, go, or price (no budget entered yet)
export function advise(est, asking, b) {
  const plan = offerPlan(est, asking);
  if (!b || !budgetReady(b)) return { call: 'price', plan, verdict: plan.verdict };
  const top = highestFit(plan.stop, b), open = assess(plan.open, b);
  const at = { open, aim: assess(plan.aim, b), ask: asking ? assess(asking, b) : null };
  // If the bank values the home at our estimate, it lends on that figure and the buyer pays the rest.
  const gapCash = asking > est.mid ? ((asking - est.mid) * (at.ask?.loanPct ?? 90)) / 100 : 0;
  const base = { verdict: plan.verdict, at, top, gapCash };
  if (top < plan.open) return { ...base, call: 'over', plan: null, need: open };
  const capped = top < plan.stop, fair = plan.aim;
  const mine = { ...plan, stop: top, aim: Math.min(plan.aim, top), limited: capped };
  at.aim = assess(mine.aim, b);
  const call = plan.verdict === 'suspicious' ? 'careful' : top < fair ? 'lowonly' : plan.verdict === 'high' || plan.verdict === 'upper' ? 'haggle' : at.aim.tight ? 'tight' : 'go';
  return { ...base, call, plan: mine };
}
