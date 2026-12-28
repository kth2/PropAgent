// The buyer's own to-do list, in date order. Pure function: details in, steps out.
import { assess, monthsTo } from './advice.js';

const rm = (n) => 'RM ' + Math.round(n).toLocaleString('en-MY');
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const addMonths = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth() + n, 1); x.setDate(Math.min(d.getDate(), new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); return x; };
export const dayOf = (d) => `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`;
export const monthOf = (d) => `${MON[d.getMonth()]} ${d.getFullYear()}`;
export const parseDay = (s) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };

// How much of the shares must be sold to buy at this price, after cash, deposits and EPF.
export function sharesToSell(a, b) {
  const near = b.cash + b.fd;
  return Math.min(b.sharesNet, Math.max(0, a.keep + a.u.signing - near, a.keep + a.u.total - a.epf - near));
}

// `wish` is the price the buyer has in mind. When it does not fit, the first step says how to get there
// and the other steps are for `price`, which does.
export function planSteps(b, price, help, now = new Date(), wish = price) {
  const a = assess(price, b), w = assess(wish, b), sign = addMonths(now, b.when), out = [], has = (id, ...s) => help.some((h) => h.id === id && s.includes(h.status));
  const add = (at, when, title, text, link) => out.push({ at, when, title, text, link }), day = (n) => new Date(now.getTime() + n * 864e5), after = (n) => new Date(sign.getTime() + n * 864e5);
  if (!w.fits) {
    const n = b.saveMonthly ? monthsTo(wish, b, b.saveMonthly) : null;
    add(day(-1), 'First', 'Close the gap', `${w.over ? `The instalment at ${rm(wish)} would be about ${rm(w.over)} a month over ${w.bySpend ? 'what your living costs leave' : 'your limit'}. ` : ''}${w.short ? `You are about ${rm(w.short)} short in cash. ` : ''}${n ? `If you keep saving ${rm(b.saveMonthly)} a month, this price fits around ${monthOf(addMonths(now, n))}.` : w.over ? 'Saving alone does not fix this soon. Look at a lower price, clear a loan, or buy with someone.' : 'Look at a lower price, or save each month until the gap is closed.'}`);
  }
  add(day(0), 'This week', 'Get your credit report', 'Ask for your CCRIS report free through Bank Negara’s eCCRIS. Fix any late payment before a bank sees it. Do not take a new car or personal loan before you buy.');
  if (a.keep) add(day(0), 'This week', `Set aside ${rm(a.keep)} for emergencies`, `That is ${b.months} months of living costs, current loans and the new instalment. The plan never spends it on the home.`);
  for (const f of b.fds) {
    if (!f.amount) continue;
    if (!f.date) add(day(0), 'This week', `Find the end date of your ${rm(f.amount)} fixed deposit`, 'Taking it out early usually loses the interest. Add the date in your details.');
    else if (f.date < now) add(day(0), 'This week', `Check your ${rm(f.amount)} fixed deposit`, `Its end date, ${dayOf(f.date)}, has passed. It may have renewed by itself. Ask the bank for the new date.`);
    else if (f.date <= sign) add(f.date, `By ${dayOf(f.date)}`, `Stop the renewal of your ${rm(f.amount)} fixed deposit`, 'Many banks renew by themselves. Tell the bank to pay it into your savings account instead.');
    else add(f.date, `After ${dayOf(f.date)}`, `Use your ${rm(f.amount)} fixed deposit`, `It ends after ${monthOf(sign)}, when you hope to sign. Signing later keeps the interest. Taking it out early usually loses it.`);
  }
  if (b.sharesNet) {
    const sell = sharesToSell(a, b), by = addMonths(now, Math.max(0, b.when - 1));
    if (sell > 0) add(by, b.when > 1 ? `By ${monthOf(by)}` : 'Before you offer', `Turn about ${rm(sell)} of shares into cash`, 'Do this before you sign anything. Share prices can fall in the same month you need the money.');
    else add(day(1), 'No rush', 'You do not need to sell shares for this price', 'Your cash, fixed deposits and EPF cover it, with the emergency fund kept aside.');
  }
  if (has('mutiaraku', 'maybe')) add(day(1), 'This month', 'Register for Penang affordable homes', 'It is free and you can keep looking at other homes while you wait.', ['#help', 'See the rules']);
  const soon = b.when > 2 ? addMonths(now, b.when - 2) : day(2), early = b.when > 2 ? `In ${monthOf(addMonths(now, b.when - 2))}` : 'This month';
  add(soon, early, 'Ask 2 or 3 banks how much they would lend', `Ask for a loan of about ${rm(a.u.loan)} over ${b.years} years. Compare the interest rate and the lock-in period.${!a.fitsCash && has('cagamas', 'maybe') ? ' Ask about the Cagamas First Home programme, since cash is your main gap.' : ''}`);
  add(soon, early, 'Pick 3 to 5 homes from past prices', `Look at homes up to about ${rm(price)}.`, ['#explore', 'Search prices']);
  add(after(-1), 'When you like one', 'Check it, then make an offer', `The first deposit is often 2% to 3%, about ${rm(price * 0.02)} to ${rm(price * 0.03)}. Ask for it in writing that you get it back if your loan is refused.`, ['#check', 'Check a home']);
  const y = sign.getFullYear();
  add(sign, `Around ${monthOf(sign)}`, 'Sign the SPA', `Have about ${rm(a.u.signing)} ready by this day.${price > 500000 && price <= 750000 && now.getFullYear() < 2027 ? ' Do not sign before 1 January 2027, because the new stamp duty discount above RM500,000 starts then.' : ''}${has('tax', 'yes', 'ask') ? ' Sign by 31 December 2027 to keep the income tax relief.' : y > 2027 ? ' Signing by 31 December 2027 instead would keep the income tax relief.' : ''}`);
  if (a.epf) add(after(1), 'After you sign', 'Apply for your EPF money', `You can take about ${rm(a.epf)}. You need the signed SPA and the bank’s loan letter.`);
  add(after(90), 'Before the keys', 'Pay the rest', `About ${rm(a.u.later)} for ${a.u.down > a.u.first + 1 ? 'the rest of the down payment, ' : ''}stamp duty, repairs and moving.`);
  if (has('tax', 'yes', 'ask')) add(after(365), 'Each year, for 3 years', 'Claim the loan interest in your tax form', 'Start with the first year you pay interest. Ask the bank for a yearly interest statement.');
  return out.sort((x, y) => x.at - y.at);
}
