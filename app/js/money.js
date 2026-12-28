// Buying costs and loan sums for a Malaysian citizen. Sources and dates are listed in the README.
export const RATES = {
  checked: '2026-12-28',
  opr: 2.75,
  transferTiers: [[100000, 0.01], [500000, 0.02], [1000000, 0.03], [Infinity, 0.04]],
  loanDuty: 0.005,
  legalTiers: [[500000, 0.0125], [7500000, 0.01]], // Solicitors' Remuneration Order 2023, most a lawyer may charge
  legalMinimum: 500,
  serviceTax: 0.08,
  smallFees: 2000, // bank valuation, searches and copies: a rough guess
  maxYears: 35, maxAge: 70, // usual limits for a home loan
};

const tiered = (amount, tiers) => { let sum = 0, from = 0; for (const [to, rate] of tiers) { if (amount > from) sum += (Math.min(amount, to) - from) * rate; from = to; } return sum; };
export const transferDuty = (price) => tiered(price, RATES.transferTiers);
export const legalFee = (amount) => (amount > 0 ? Math.max(RATES.legalMinimum, tiered(amount, RATES.legalTiers)) : 0);

// First-home relief. SPA signed up to 31 Dec 2026: full relief to RM500,000, nothing above.
// SPA signed 2027 to 2030, as announced in Budget 2027: also half relief on the part from RM500,000 to RM750,000.
// LHDN's published example splits the loan the same way but uses a loan equal to the price. For a smaller loan
// the same share of the price is used, which gives the slightly higher duty.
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

// `signing` is due by the day the SPA is signed. `later` falls between signing and moving in.
export function upfront(price, { loanPct, firstHome, year, extras = 0 }) {
  const loan = price * loanPct / 100, duty = stampDuty(price, loan, { firstHome, year });
  const legal = (legalFee(price) + legalFee(loan)) * (1 + RATES.serviceTax), small = RATES.smallFees;
  const down = price - loan, first = Math.min(down, price * 0.1);
  const signing = first + legal + small, later = down - first + duty.transfer + duty.loan + extras;
  return { loan, down, first, duty, legal, small, extras, signing, later, total: signing + later };
}

// EPF pays the gap between the price and the loan plus 10% of the price, or the whole Akaun Sejahtera, whichever is lower.
export const epfAllowed = (price, loan, balance) => (balance >= 500 ? Math.min(balance, price - loan + price * 0.1) : 0);
