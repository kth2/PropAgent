// Government help for a first home in Penang: who qualifies, what it is worth, when it ends and where it was checked.
// Pure functions. Every rule was read on the date in CHECKED. Update the rules and the date together.
import { assessAt } from './advice.js';
import { epfAllowed, instalment, stampDuty } from './money.js';

export const CHECKED = '28 December 2026';
const rm = (n) => 'RM ' + Math.round(n).toLocaleString('en-MY');

// Income tax bands. The top rates are the lower ones proposed for 2027, so the saving is not overstated.
const BANDS = [[5000, 0], [20000, 0.01], [35000, 0.03], [50000, 0.06], [70000, 0.11], [100000, 0.18], [Infinity, 0.24]];
const tax = (x) => { let sum = 0, from = 0; for (const [to, r] of BANDS) { if (x > from) sum += (Math.min(x, to) - from) * r; from = to; } return sum; };
const RELIEFS = 16000; // RM12,000 personal and RM4,000 EPF

// Relief on loan interest for three years: up to RM7,000 a year to RM500,000, RM5,000 to RM750,000.
export function interestRelief(price, loan, b) {
  const cap = price <= 500000 ? 7000 : price <= 750000 ? 5000 : 0;
  if (!cap || !b.gross) return { cap, saved: 0 };
  const people = b.joint ? 2 : 1, chargeable = Math.max(0, (b.gross * 12) / people - RELIEFS), pay = instalment(loan, b.rate, b.years);
  let left = loan, saved = 0;
  for (let y = 0; y < 3; y++) {
    let interest = 0; for (let m = 0; m < 12; m++) { const i = (left * b.rate) / 1200; interest += i; left -= pay - i; }
    saved += people * (tax(chargeable) - tax(Math.max(0, chargeable - Math.min(cap, interest) / people)));
  }
  return { cap, saved };
}

// Rumah MutiaraKu: [type, highest household pay a month, highest price]
export const MUTIARAKU = [['C1', 8000, 150000], ['C2', 10000, 200000], ['C3', 12000, 300000], ['D', 15000, 400000]];

const SRC = {
  bar: ['Malaysian Bar circular on the exemption orders', 'https://www.malaysianbar.org.my/cms/upload_files/document/Circular%20No%20128-2026.pdf'],
  lhdn: ['LHDN on the 2027 rules, Malay Mail', 'https://www.malaymail.com/news/malaysia/2026/12/03/lhdn-first-home-stamp-duty-exemption-for-properties-up-to-rm750000-to-take-effect-jan-1/245747'],
  relief: ['LHDN list of tax reliefs', 'https://www.hasil.gov.my/en/individu/pelepasan-cukai/'],
  mof: ['Finance Ministry tax measures (PDF)', 'https://belanjawan.mof.gov.my/pdf/belanjawan2025/ucapan/tax-measure.pdf'],
  epf: ['EPF, Buy House Withdrawal', 'https://www.kwsp.gov.my/en/member/house-withdrawal/buy-house'],
  cagamas: ['Cagamas First Home programme', 'https://csrp.cagamas.com.my/products/first-home-mortgage-guarantee-programme-fhmgp'],
  sjkp: ['SJKP, who qualifies', 'https://www.sjkp.com.my/skim-my/kelayakan'],
  sjkpM: ['SJKP Madani', 'https://www.sjkp.com.my/skim-my/skim-sjkp-madani'],
  lpnpp: ['Penang State Housing Board', 'https://www.lpnpp.gov.my/ms/perkhidmatan/rumah-mutiaraku'],
  mutiara: ['Penang government news, November 2026', 'https://www.buletinmutiara.com/penang-to-offer-1133-affordable-homes-under-rent-to-own-scheme/'],
  mkc: ['Guide to type C (not official)', 'https://www.penang-traveltips.com/malaysia/penang/rumah-mutiaraku-c.htm'],
  lppsa: ['LPPSA', 'https://www.lppsa.gov.my/'],
};

// status: yes, maybe (likely, but a rule or a decision is open), ask (a detail is missing), no
export function helpFor(price, b, loanPct = 90) {
  const loan = price * loanPct / 100, out = [], citizen = b.citizen !== false, owner = 'This is only for people who have never owned a home, including a share, an inherited home or a gift.';
  const add = (id, name, status, short, why, o) => out.push({ id, name, status, short, why, worth: 0, ...o });
  const notCitizen = 'This is only for Malaysian citizens.', first = b.neverOwned !== false;

  {
    const o = { ends: price <= 500000 ? 'Law now for SPAs signed to 31 December 2027. Announced to continue to 31 December 2030.' : 'Announced for SPAs signed from 1 January 2027 to 31 December 2030.', ask: 'Your lawyer, before you sign. The lawyer claims it for you.', src: [SRC.bar, SRC.lhdn] };
    const d = stampDuty(price, loan, { firstHome: citizen && first, year: b.year }), name = 'Stamp duty discount';
    if (!citizen) add('stamp', name, 'no', 'Citizens only', notCitizen, o);
    else if (!first) add('stamp', name, 'no', 'First home only', owner, o);
    else if (b.year > 2030) add('stamp', name, 'no', 'Ended', 'The announced discount stops for SPAs signed after 31 December 2030.', o);
    else if (price <= 500000) add('stamp', name, b.year <= 2027 ? 'yes' : 'maybe', `Saves ${rm(d.saved)}`, `You pay no stamp duty on the transfer or the loan, because the price is RM500,000 or less.${b.year <= 2027 ? ' Homes bought from an owner count too, not only new ones.' : ' The order for 2028 onwards still has to be published.'} The test is the market value, not only the price you agree. Serviced apartments and SOHO units may be refused, so ask first.`, { ...o, worth: d.saved });
    else if (price <= 750000 && b.year >= 2027) add('stamp', name, 'maybe', `May save ${rm(d.saved)}`, `From 2027 the first RM500,000 is free and the rest is half price. LHDN said on 3 December 2026 that the order should be published by 31 December. We found no official word yet on whether homes bought from an owner are covered. If they are not, you would pay about ${rm(d.saved)} more, so keep that aside until your lawyer confirms.`, { ...o, worth: d.saved });
    else add('stamp', name, 'no', price > 750000 ? 'Price above RM750,000' : 'Price above RM500,000', price > 750000 ? 'Homes above RM750,000 pay full duty on the whole price.' : 'For an SPA signed in 2026, a home above RM500,000 pays full duty on the whole price.', o);
  }
  {
    const name = 'Income tax relief on loan interest', r = interestRelief(price, loan, b);
    const o = { ends: 'For SPAs signed from 1 January 2025 to 31 December 2027. We found no extension.', ask: 'LHDN, or claim it yourself in your yearly tax form. Keep the SPA and the bank’s interest statement.', src: [SRC.relief, SRC.mof] };
    if (!citizen) add('tax', name, 'no', 'Citizens only', notCitizen, o);
    else if (!first) add('tax', name, 'no', 'First home only', 'This is only for a first home.', o);
    else if (b.year > 2027) add('tax', name, 'no', 'Ends before you sign', 'You plan to sign after 31 December 2027. Signing before then would keep this relief.', o);
    else if (!r.cap) add('tax', name, 'no', 'Price above RM750,000', 'The relief stops at RM750,000.', o);
    else if (!b.gross) add('tax', name, 'ask', 'Add your pay before deductions', `You can take up to ${rm(r.cap)} a year off the income you are taxed on, for 3 years. Add your pay before deductions to see what that saves.`, o);
    else if (r.saved < 1) add('tax', name, 'no', 'You pay little or no income tax', 'A relief only helps people who pay income tax.', o);
    else add('tax', name, 'yes', `Saves about ${rm(r.saved)} over 3 years`, `You can take up to ${rm(r.cap)} a year of loan interest off the income you are taxed on, for 3 years in a row. You must live in the home and not rent it out.${b.joint ? ' Two owners share the limit.' : ''} The saving is our estimate from your pay.`, { ...o, worth: r.saved });
  }
  {
    const name = 'EPF housing withdrawal', o = { ends: 'No end date. Apply within 3 years of signing the SPA.', ask: 'EPF, through the i-Akaun app.', src: [SRC.epf] };
    const got = epfAllowed(price, loan, b.epf || 0);
    if (b.age >= 55) add('epf', name, 'no', 'Below age 55 only', 'This withdrawal is for members below 55.', o);
    else if (!b.epf) add('epf', name, 'ask', 'Add your EPF balance', 'You can use money from Akaun Sejahtera (the old Account 2) for a home. Add the balance to see how much.', o);
    else if (!got) add('epf', name, 'no', 'Balance below RM500', 'Akaun Sejahtera must hold at least RM500.', o);
    else add('epf', name, 'yes', `Up to ${rm(got)} of your own money`, 'This is your own retirement money, not a gift. EPF pays it only after you have a signed SPA and an approved loan, so it cannot pay the deposit. What you leave inside keeps earning dividends.', o);
  }
  // Bigger loans: less cash at the start, more to repay.
  const full = assessAt(price, b, 100), usual = assessAt(price, b, 90), more = full.monthly - usual.monthly;
  const trade = `You would need about ${rm(price * 0.1)} less for the down payment, but the instalment rises by about ${rm(more)} a month.${full.fitsPay ? '' : ` At ${rm(full.monthly)} a month it would go over the limit you set.`}`;
  {
    const name = 'First Home loan guarantee (Cagamas)', o = { ends: 'No end date given for the programme. Its promotion ends on 31 December 2026.', ask: 'Banks that take part, such as BSN, Maybank Islamic, Public Bank, RHB, Affin and Bank Muamalat.', src: [SRC.cagamas] };
    if (!citizen) add('cagamas', name, 'no', 'Citizens only', notCitizen, o);
    else if (!first) add('cagamas', name, 'no', 'First home only', 'This is only for first-time buyers. An inherited home does not count against you here, so ask the bank if that is your case.', o);
    else if (price > 1000000) add('cagamas', name, 'no', 'Price above RM1 million', 'The home must cost RM1 million or less.', o);
    else if (!b.gross) add('cagamas', name, 'ask', 'Add your pay before deductions', 'It is for buyers earning up to RM15,000 a month before deductions, counted together if two people buy.', o);
    else if (b.gross > 15000) add('cagamas', name, 'no', 'Pay above RM15,000', 'Pay before deductions must be RM15,000 a month or less, counted together if two people buy.', o);
    else add('cagamas', name, 'maybe', 'Loan of up to 100%, bank decides', `It lets a bank lend the full price${price * 1.1 <= 500000 ? ', or up to 110% to cover fees as well' : ''}. ${trade} It is not free money.`, o);
  }
  {
    const madani = price <= 300000, name = 'Government loan guarantee (SJKP)', o = { ends: 'No end date given. Budget 2027 keeps it funded.', ask: 'Banks that take part, or SJKP.', src: madani ? [SRC.sjkp, SRC.sjkpM] : [SRC.sjkp] };
    const load = b.gross ? (full.monthly + b.debts) / b.gross : 0;
    if (!citizen) add('sjkp', name, 'no', 'Citizens only', notCitizen, o);
    else if (!first) add('sjkp', name, 'no', 'First home only', 'This is only for a first home that you will live in.', o);
    else if (price > 500000) add('sjkp', name, 'no', 'Loan above RM500,000', 'The loan, with fees, can be RM500,000 at most.', o);
    else if (!b.gross) add('sjkp', name, 'ask', 'Add your pay before deductions', 'All your loan payments together must stay within 65% of your pay before deductions.', o);
    else if (load > 0.65) add('sjkp', name, 'no', 'Loan payments too high', `With a full loan, your loan payments would be ${Math.round(load * 100)}% of your pay before deductions. The limit is 65%.`, o);
    else add('sjkp', name, 'maybe', b.job === 'self' ? 'Made for people without a payslip' : 'Mostly for people without a payslip', `The government backs the loan so that a bank can lend up to the full price${madani ? ', plus up to 20% for fees, repairs and furniture' : ''}. ${b.job === 'self' ? '' : 'SJKP also lists people with fixed pay, but not every bank accepts them. '}${trade} You also need a clean record of loan payments.`, o);
  }
  if (b.job === 'gov') add('lppsa', 'Government staff home loan (LPPSA)', 'maybe', 'Ask before you go to a bank', 'Permanent government staff can borrow from LPPSA instead of a bank, at a fixed rate. We have not checked its current terms.', { ends: 'Not checked.', ask: 'LPPSA or your department.', src: [SRC.lppsa] });
  {
    const name = 'Penang affordable homes (Rumah MutiaraKu)', o = { ends: 'No end date. Homes are offered project by project.', ask: 'Penang State Housing Board (LPNPP), at Komtar or on its website. Registering is free. Never pay an agent for it.', src: [SRC.lpnpp, SRC.mutiara, SRC.mkc] };
    const can = MUTIARAKU.filter((t) => b.gross && b.gross <= t[1]), top = can.at(-1);
    if (!citizen) add('mutiaraku', name, 'no', 'Citizens only', notCitizen, o);
    else if (b.age && b.age < 21) add('mutiaraku', name, 'no', 'From age 21', 'You must be at least 21.', o);
    else if (!b.penang) add('mutiaraku', name, 'no', 'Penang voters only', 'You must be registered to vote in Penang, and be born here, live here or work here.', o);
    else if (!b.gross) add('mutiaraku', name, 'ask', 'Add your pay before deductions', 'The limit is on the pay of husband and wife together, before deductions.', o);
    else if (!top) add('mutiaraku', name, 'no', 'Pay above RM15,000', 'The highest type is for households earning up to RM15,000 a month.', o);
    else add('mutiaraku', name, 'maybe', `Homes up to ${rm(top[2])}, by waiting list`, `New homes sold at a fixed low price. On your pay you could ask for type ${can.map((t) => t[0]).join(', ').replace(/, (\w+)$/, ' or $1')}. You cannot sell for 10 years if the price is below RM300,000, or 5 years from RM300,000 up, and type D may not be sold on the open market. We could not open the board’s own rule page, so confirm the pay limits with them.`, o);
  }
  return out;
}

// Being a little above a price limit can cost more than the difference in price.
export function capCost(price, b, loanPct = 90) {
  if (!b.firstHome || b.year > 2030) return null;
  const cap = [500000, 750000].find((c) => price > c && price <= c * 1.06);
  if (!cap) return null;
  const duty = (p, year = b.year) => { const d = stampDuty(p, p * loanPct / 100, { firstHome: true, year }); return d.transfer + d.loan; };
  const relief = (p) => (b.year <= 2027 ? interestRelief(p, p * loanPct / 100, b).saved : 0);
  const lost = relief(cap) - relief(price);
  return { cap, extra: duty(price) - duty(cap) + lost, worst: duty(price, 2026) - duty(cap) + lost };
}

export const NOT_COUNTED = [
  ['Penang 5% discount on unsold new homes', 'It ran from 1 June 2025 to 31 May 2026. We found no notice that it was extended. If you buy a finished, unsold home from a developer, ask if a discount still applies.', ['The Edge', 'https://theedgemalaysia.com/node/759456']],
  ['Skim Rumah Pertamaku (My First Home Scheme)', 'Closed on 1 April 2023. Many websites still list it. The Cagamas programme above replaced it.', ['EdgeProp', 'https://www.edgeprop.my/content/1918620/cagamas%E2%80%99-first-home-loans-rm500000-cap-limits-110-financing']],
];
