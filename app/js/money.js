// Buying costs and loan sums for a Malaysian citizen. Sources and dates are listed in the README.
export const RATES = {
  checked: '2026-12-25',
  opr: 2.75,
  transferTiers: [[100000, 0.01], [500000, 0.02], [1000000, 0.03], [Infinity, 0.04]],
  loanDuty: 0.005,
  legalTiers: [[500000, 0.0125], [7500000, 0.01]], // Solicitors' Remuneration Order 2023, most a lawyer may charge
  legalMinimum: 500,
  serviceTax: 0.08,
};

const tiered = (amount, tiers) => { let sum = 0, from = 0; for (const [to, rate] of tiers) { if (amount > from) sum += (Math.min(amount, to) - from) * rate; from = to; } return sum; };
export const transferDuty = (price) => tiered(price, RATES.transferTiers);
export const legalFee = (amount) => (amount > 0 ? Math.max(RATES.legalMinimum, tiered(amount, RATES.legalTiers)) : 0);

// First-home relief. SPA signed up to 31 Dec 2026: full relief to RM500,000, nothing above.
// SPA signed 2027 to 2030, as announced in Budget 2027: also half relief on the part from RM500,000 to RM750,000.
// The announcement does not spell out how the split works for the loan, so the same share of the price is used.
export function stampDuty(price, loan, { firstHome, year }) {
  const transfer = transferDuty(price), loanDuty = loan * RATES.loanDuty;
  const full = { transfer, loan: loanDuty, saved: 0, note: 'none' };
  if (!firstHome || year > 2030) return full;
  if (price <= 500000) return { transfer: 0, loan: 0, saved: transfer + loanDuty, note: 'full' };
  if (year >= 2027 && price <= 750000) {
    const t = (transfer - transferDuty(500000)) / 2, l = loanDuty * ((price - 500000) / price) / 2;
    return { transfer: t, loan: l, saved: transfer + loanDuty - t - l, note: 'part' };
  }
  return full;
}

export function instalment(loan, ratePct, years) {
  const n = years * 12, r = ratePct / 1200;
  return !n ? 0 : r ? (loan * r) / (1 - (1 + r) ** -n) : loan / n;
}
export function loanFor(monthly, ratePct, years) {
  const n = years * 12, r = ratePct / 1200;
  return r ? (monthly * (1 - (1 + r) ** -n)) / r : monthly * n;
}

export function upfront(price, { loanPct, firstHome, year, extras = 0 }) {
  const loan = price * loanPct / 100, duty = stampDuty(price, loan, { firstHome, year });
  const legal = (legalFee(price) + legalFee(loan)) * (1 + RATES.serviceTax);
  const down = price - loan;
  return { loan, down, duty, legal, extras, total: down + duty.transfer + duty.loan + legal + extras };
}

// Highest price that both the monthly limit and the cash in hand allow.
export function maxPrice(b) {
  const monthly = Math.max(0, b.income * b.dsr / 100 - b.debts);
  const byLoan = b.loanPct > 0 ? loanFor(monthly, b.rate, b.years) / (b.loanPct / 100) : Infinity;
  const fits = (p) => upfront(p, b).total <= b.savings;
  // Costs jump at the relief limits, so search down in small steps from a coarse upper bound.
  let byCash = 0;
  for (let p = 5000; p <= 5000000; p += 5000) if (fits(p)) byCash = p;
  const max = Math.floor(Math.min(byLoan, byCash) / 5000) * 5000;
  // Below a relief limit the cash rule can fail just above it and pass again; make sure the answer itself passes.
  let ok = max; while (ok > 0 && !fits(ok)) ok -= 5000;
  return { max: ok, byLoan, byCash, monthly, limit: byLoan < byCash ? 'income' : 'cash' };
}
