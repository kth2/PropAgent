// Puts the price estimate and the buyer's own budget together into one recommendation. Pure functions.
import { offerPlan } from './estimate.js';
import { instalment, upfront } from './money.js';

export const budgetReady = (b) => b.income > 0 && b.savings > 0 && b.years > 0 && b.dsr > 0;

// What one price means for this buyer.
export function assess(price, b) {
  const u = upfront(price, b), monthly = instalment(u.loan, b.rate, b.years);
  const room = Math.max(0, (b.income * b.dsr) / 100 - b.debts); // what is left for a home loan each month
  const over = monthly - room, left = b.savings - u.total;
  const later = instalment(u.loan, b.rate + 1, b.years);
  const fitsPay = over <= 0.5, fitsCash = left >= 0;
  return { price, monthly, later, room, share: (monthly + b.debts) / b.income, cash: u.total, left, over: Math.max(0, over), short: Math.max(0, -left),
    fitsPay, fitsCash, fits: fitsPay && fitsCash, tight: fitsPay && fitsCash && later > room + 0.5 };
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
  const gapCash = asking > est.mid ? ((asking - est.mid) * b.loanPct) / 100 : 0;
  const base = { verdict: plan.verdict, at, top, gapCash };
  if (top < plan.open) return { ...base, call: 'over', plan: null, need: open };
  const capped = top < plan.stop, fair = plan.aim;
  const mine = { ...plan, stop: top, aim: Math.min(plan.aim, top), limited: capped };
  at.aim = assess(mine.aim, b);
  const call = plan.verdict === 'suspicious' ? 'careful' : top < fair ? 'lowonly' : plan.verdict === 'high' || plan.verdict === 'upper' ? 'haggle' : at.aim.tight ? 'tight' : 'go';
  return { ...base, call, plan: mine };
}
