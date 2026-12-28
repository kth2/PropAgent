import { estimate, roundTo, median, isHighRise, S } from './estimate.js';
import { RATES, instalment } from './money.js';
import { advise, assess, assessAt, budgetReady, maxPrice, monthsTo } from './advice.js';
import { CHECKED, NOT_COUNTED, capCost, helpFor } from './help.js';
import { addMonths, dayOf, monthOf, parseDay, planSteps, sharesToSell } from './plan.js';
import { STEPS, TERMS, CHECKS } from './guide.js';

const VERSION = '28 December 2026, second update';
const SQFT = 10.7639;
const $ = (q, el = document) => el.querySelector(q);
const view = $('#view');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const rm = (n) => 'RM ' + Math.round(n).toLocaleString('en-MY');
const rmk = (n) => (n >= 1e6 ? `RM ${(n / 1e6).toFixed(2)}m` : `RM ${Math.round(n / 1000)}k`);
const pct = (n) => Math.round(Math.abs(n) * 100) + '%';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const month = (ym) => `${MON[ym % 12]} ${Math.floor(ym / 12)}`;
const today = () => { const d = new Date(); return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`; };
const num = (v) => { const n = Number(String(v ?? '').replace(/[^\d.]/g, '')); return Number.isFinite(n) ? n : 0; };
const title = (s) => s.toLowerCase().replace(/(^|[\s(/@-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Ii|Iii|Iv|Ijm|Usm)\b/g, (m) => m.toUpperCase());

const AREAS = { 'Timur Laut': 'George Town side, island', 'Barat Daya': 'Bayan Lepas and Balik Pulau side, island', 'Seberang Perai Utara': 'Butterworth side, mainland',
  'Seberang Perai Tengah': 'Bukit Mertajam side, mainland', 'Seberang Perai Selatan': 'Batu Kawan and Nibong Tebal side, mainland' };
const TYPE = ['Condo or apartment', 'Flat', 'Low-cost flat', 'Town house', 'Terrace, 1 storey', 'Terrace, 2 storey', 'Cluster house', 'Semi-detached, 1 storey', 'Semi-detached, 2 storey', 'Detached (bungalow)', 'Low-cost house'];
const GROUPS = { all: ['All homes', null], condo: ['Condo or apartment', [0]], flat: ['Flat', [1, 2]], terrace: ['Terrace or town house', [3, 4, 5, 10]], semi: ['Semi-D or detached', [6, 7, 8, 9]] };

/* Saved in this browser only. Nothing here is ever sent anywhere: the page's security policy blocks it. */
const KEY = 'propagent.v1';
const blank = () => ({ find: { q: '', side: 'all', group: 'all', max: '', sort: 'sales', fit: false }, check: { scheme: '', type: '', size: '', built: '', ask: '', done: false },
  budget: { v: 2, age: '', job: 'salary', joint: false, citizen: true, firstHome: true, penang: false, income: '', gross: '', debts: '', spend: '', saveMonthly: '', cash: '', fds: [{ amount: '', date: '' }], shares: '', epf: '',
    target: '', when: 3, extras: 10000, months: 6, dsr: 40, loanPct: 'auto', rate: 4, years: '', shareCut: 10 }, homes: [] });
// Before version 2 there was one savings box, a fixed 90% loan and a typed loan length.
function oldBudget(b) {
  if (!b || b.v === 2) return b;
  const { savings, year, ...keep } = b;
  return { ...keep, v: 2, cash: savings || '', moved: !!savings, loanPct: Number(b.loanPct) === 90 || !b.loanPct ? 'auto' : b.loanPct, years: Number(b.years) === 35 ? '' : b.years || '' };
}
function merge(saved) {
  const b = blank(); if (!saved || typeof saved !== 'object') return b;
  for (const k of ['find', 'check']) Object.assign(b[k], saved[k]);
  Object.assign(b.budget, oldBudget(saved.budget));
  if (!Array.isArray(b.budget.fds) || !b.budget.fds.length) b.budget.fds = blank().budget.fds;
  b.homes = Array.isArray(saved.homes) ? saved.homes.filter((h) => h && h.key && Array.isArray(h.asks) && h.asks.length) : [];
  return b;
}
let st = blank(), storeOk = true;
try { st = merge(JSON.parse(localStorage.getItem(KEY))); } catch { storeOk = false; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { storeOk = false; } };
let toastTimer; const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => e.classList.remove('on'), 2200); };

/* data */
let D, byScheme, keyOf, idOf;
async function load() {
  const r = await fetch('data/penang.json'); if (!r.ok) throw new Error(r.status);
  D = await r.json(); byScheme = D.schemes.map(() => []);
  for (const s of D.sales) byScheme[s[S.scheme]].push(s);
  // Saved homes remember a scheme by name, since its position can change when the data is refreshed.
  keyOf = (i) => D.schemes[i].join('|'); idOf = new Map(D.schemes.map((s, i) => [s.join('|'), i]));
}
const nameOf = (i) => title(D.schemes[i][2]);
const areaOf = (i) => AREAS[D.districts[D.schemes[i][0]]];
const island = (i) => D.schemes[i][0] < 2;
const recent = (list, months = 24) => list.filter((s) => s[S.ym] > D.meta.to - months);
const psf = (list) => median(list.map((s) => s[S.price] / (s[S.area] * SQFT)));
const typesIn = (i) => { const m = new Map(); for (const s of byScheme[i]) m.set(s[S.type], (m.get(s[S.type]) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
const myBudget = () => { const b = budgetNow(); return budgetReady(b) ? b : null; };
const GUESS_SPEND = 0.5; // share of take-home pay used for living costs until the buyer gives a figure
function budgetNow() {
  const b = st.budget, n = (k) => num(b[k]), age = n('age'), income = n('income'), when = n('when'), sign = addMonths(new Date(), when);
  const fds = b.fds.map((f) => ({ amount: num(f.amount), date: parseDay(f.date) })), fd = fds.reduce((t, f) => t + f.amount, 0), sharesNet = n('shares') * (1 - Math.min(100, n('shareCut')) / 100);
  return { age, job: b.job, joint: !!b.joint, citizen: !!b.citizen, neverOwned: !!b.firstHome, firstHome: !!(b.citizen && b.firstHome), penang: !!b.penang, income, gross: n('gross'), debts: n('debts'),
    spend: String(b.spend).trim() === '' ? income * GUESS_SPEND : n('spend'), spendGuess: String(b.spend).trim() === '', saveMonthly: n('saveMonthly'),
    cash: n('cash'), fds, fd, shares: n('shares'), sharesNet, early: n('cash') + fd + sharesNet, epf: age >= 55 ? 0 : n('epf'), target: n('target'), when, sign, year: sign.getFullYear(),
    extras: n('extras'), months: n('months'), dsr: n('dsr'), rate: n('rate'), loanPct: b.loanPct === 'auto' ? 'auto' : Math.min(100, n('loanPct')), years: Math.max(0, Math.min(RATES.maxYears, n('years') || RATES.maxYears, age ? RATES.maxAge - age : RATES.maxYears)) };
}

const opts = (o, sel) => o.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(sel) ? ' selected' : ''}>${esc(t)}</option>`).join('');
const field = (id, label, v, hint = '', cls = '') => `<label class="${cls}" for="${id}">${label}${hint ? `<small>${hint}</small>` : ''}<input id="${id}" inputmode="decimal" autocomplete="off" value="${esc(v)}"></label>`;

/* a row of shophouses for the header */
function houses() {
  const c = ['#f5bd45', '#e8f3f1', '#e2775c', '#9fd3cf', '#f7e3b5', '#c2371b', '#e8f3f1', '#f5bd45', '#9fd3cf', '#e2775c']; let o = '';
  c.forEach((f, i) => { const x = i * 40, h = [58, 64, 55, 66, 60, 57, 65, 59, 62, 56][i], y = 78 - h, w = i % 2 ? '#0b5a5e' : '#14484b';
    o += `<path fill="${f}" d="M${x} 78V${y + 6}h40v72z"/><path fill="#a8391f" d="M${x} ${y + 7}l4-7h32l4 7z"/>`;
    for (const k of [5, 16, 27]) o += `<path fill="${w}" d="M${x + k} ${y + 30}V${y + 17}a4 4 0 0 1 8 0v13z"/>`;
    o += `<path fill="#00000022" d="M${x} ${y + 35}h40v4H${x}z"/><path fill="${w}" d="M${x + 14} 78V${y + 46}h12v${32 - y}z"/><path fill="${w}" d="M${x + 4} ${y + 47}h7v11h-7zM${x + 29} ${y + 47}h7v11h-7z"/>`; });
  return `<svg class="row" viewBox="0 0 400 78" aria-hidden="true">${o}</svg>`;
}

/* Prices */
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const reveal = (el) => { document.activeElement?.blur(); el.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' }); };
const mids = new Map(); // middle recent price for each scheme and kind of home
function midOf(i, group) {
  const k = group + i; if (mids.has(k)) return mids.get(k);
  const want = GROUPS[group]?.[1], all = byScheme[i].filter((x) => !want || want.includes(x[S.type])), r = recent(all), use = r.length >= 3 ? r : all;
  const v = all.length ? { i, m: median(use.map((x) => x[S.price])), n: r.length, thin: r.length < 3, kinds: [...new Set(use.map((x) => x[S.type]))] } : null;
  mids.set(k, v); return v;
}
const fitWord = (price, b) => { const a = assess(price, b); return a.fits ? (a.tight ? '<span class="ok">Fits, but tight</span>' : '<span class="ok">Fits your budget</span>') : `<span class="bad">Over your budget</span>`; };
let shown = 30;
function explore() {
  const f = st.find, b = myBudget();
  view.innerHTML = `<div class="hero"><div><h1>What Penang homes really sold for</h1><p>${D.meta.count.toLocaleString()} government sale records, ${month(D.meta.from)} to ${month(D.meta.to)}.</p>${houses()}</div></div>
  <section><form id="sf"><div class="grid">
    <label class="wide" for="q">Scheme or building name<input id="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="For example, Bayan Baru" value="${esc(f.q)}"></label>
    <label for="side">Where<select id="side">${opts([['all', 'All Penang'], ['island', 'Island'], ['main', 'Mainland']], f.side)}</select></label>
    <label for="group">Kind of home<select id="group">${opts(Object.entries(GROUPS).map(([k, v]) => [k, v[0]]), f.group)}</select></label>
    ${field('max', 'Highest price (RM)', f.max)}
    <label for="sort">Sort by<select id="sort">${opts([['sales', 'Most sales'], ['low', 'Lowest price'], ['high', 'Highest price']], f.sort)}</select></label>
    ${b ? `<label class="tick wide"><input type="checkbox" id="fit"${f.fit ? ' checked' : ''}>Only show homes that fit my budget</label>` : '<p class="wide soft" style="margin:0"><a href="#plan">Add your details</a> to see which homes you can afford.</p>'}
    <button class="main full wide" id="go">Search</button></div><p class="hint" id="hint" role="status"></p></form></section><section id="out"></section>`;
  $('#sf').addEventListener('input', () => { $('#hint').textContent = 'Tap Search to update the results.'; });
  $('#sf').addEventListener('submit', (e) => {
    e.preventDefault(); for (const k of ['q', 'side', 'group', 'max', 'sort']) f[k] = $('#' + k).value; f.fit = !!$('#fit')?.checked;
    save(); shown = 30; $('#hint').textContent = ''; const n = results(); toast(n ? `Search done: ${n.toLocaleString()} found` : 'Search done: nothing found'); reveal($('#out'));
  });
  results();
}
function results() {
  const f = st.find, b = myBudget(), max = num(f.max), q = f.q.trim().toUpperCase().split(/\s+/).filter(Boolean);
  let rows = [], few = 0, dear = 0;
  D.schemes.forEach((s, i) => {
    if (f.side !== 'all' && island(i) !== (f.side === 'island')) return;
    if (q.length && !q.every((w) => s[2].includes(w))) return;
    const r = midOf(i, f.group); if (!r) return;
    if (r.thin && !q.length) { few++; return; }
    if ((max && r.m > max) || (b && f.fit && !assess(r.m, b).fits)) { dear++; return; }
    rows.push(r);
  });
  rows.sort(f.sort === 'low' ? (x, y) => x.m - y.m : f.sort === 'high' ? (x, y) => y.m - x.m : (x, y) => y.n - x.n);
  const what = [f.q.trim() && `named “${f.q.trim()}”`, f.group !== 'all' && GROUPS[f.group][0].toLowerCase(), f.side !== 'all' && (f.side === 'island' ? 'on the island' : 'on the mainland'), max && `up to ${rm(max)}`, b && f.fit && 'within your budget'].filter(Boolean).join(', ');
  $('#out').innerHTML = rows.length ? `<h2>${rows.length.toLocaleString()} scheme${rows.length === 1 ? '' : 's'} found</h2><p class="soft">${what ? `Showing: ${esc(what)}. ` : ''}Prices are the middle price of sales in the last 24 months.${few ? ` ${few.toLocaleString()} schemes with fewer than 3 recent sales are hidden. Search by name to see them.` : ''}</p>
  <ul class="list">${rows.slice(0, shown).map((r) => `<li><a class="pick" href="#scheme-${r.i}"><b>${esc(nameOf(r.i))}</b><b class="num">${rm(r.m)}</b><small>${esc(areaOf(r.i))}. ${r.kinds.length > 1 ? 'Mixed home types' : TYPE[r.kinds[0]]}</small><small class="num">${r.thin ? 'older sales' : r.n + ' sales'}</small>${b ? `<small>${fitWord(r.m, b)}</small>` : ''}</a></li>`).join('')}</ul>
  ${rows.length > shown ? '<div class="acts"><button id="more">Show more</button></div>' : ''}`
    : `<h2>Nothing found</h2><p>We searched the records${what ? ` for homes ${esc(what)}` : ''} and found no match.${dear ? ` ${dear.toLocaleString()} matched but cost more than your limit.` : q.length ? ' Try part of the name. Very new or rarely sold buildings may not be in the records.' : ''}</p><div class="acts"><button id="clear">Clear the search</button></div>`;
  $('#more')?.addEventListener('click', () => { shown += 40; results(); });
  $('#clear')?.addEventListener('click', () => { st.find = blank().find; save(); shown = 30; explore(); });
  return rows.length;
}

/* One scheme */
let schemeType = null;
function scheme(i) {
  if (!D.schemes[i]) return go('explore');
  const types = typesIn(i); if (!types.some((t) => t[0] === schemeType)) schemeType = types[0][0];
  const all = byScheme[i].filter((s) => s[S.type] === schemeType), r = recent(all), use = r.length >= 3 ? r : all, high = isHighRise(schemeType);
  const lease = all.filter((s) => s[S.lease]).length, sizes = use.map((s) => s[S.area] * SQFT);
  const ask = encodeURIComponent(`${nameOf(i)} Penang`);
  view.innerHTML = `<section><p><a href="#explore">All schemes</a></p><h1>${esc(nameOf(i))}</h1><p class="soft">${esc(areaOf(i))}</p>
  ${types.length > 1 ? `<label for="stype">Kind of home<select id="stype">${opts(types.map(([t, n]) => [t, `${TYPE[t]} (${n} sales)`]), schemeType)}</select></label>` : `<p>${TYPE[schemeType]}</p>`}
  <p style="margin-top:16px" class="soft">Middle sale price, ${r.length >= 3 ? 'last 24 months' : 'all years, as there are few recent sales'}</p><div class="big">${rm(median(use.map((s) => s[S.price])))}</div>
  <p style="margin-top:8px">${use.length} sale${use.length === 1 ? '' : 's'}. ${high ? 'Unit size' : 'Land size'} about ${Math.round(median(sizes)).toLocaleString()} sq ft${high ? `, around RM ${Math.round(psf(use))} per sq ft` : ''}. ${lease === all.length ? 'Leasehold.' : lease ? 'Some leasehold, some freehold.' : 'Freehold.'}</p>
  ${budgetLine(median(use.map((s) => s[S.price])))}
  <div class="acts"><a class="btn main" id="tocheck" href="#check">Check a home here</a></div></section>
  <section><h2>Every sale since ${month(D.meta.from)}</h2><div class="chart" id="chart"></div><p class="tip" id="tip" aria-live="polite">Tap a dot to see that sale. Red lines show each year’s middle price.</p></section>
  <section><h2>Latest sales</h2><table><thead><tr><th>Month</th><th>${high ? 'Floor' : 'Built-up'}</th><th class="num">${high ? 'Size' : 'Land'}</th><th class="num">Price</th></tr></thead><tbody>
  ${all.slice(0, 12).map((s) => `<tr><td>${month(s[S.ym])}</td><td>${esc(high ? s[S.level] || 'not given' : s[S.floor] ? Math.round(s[S.floor] * SQFT).toLocaleString() + ' sq ft' : 'not given')}</td><td class="num">${Math.round(s[S.area] * SQFT).toLocaleString()} sq ft</td><td class="num">${rm(s[S.price])}</td></tr>`).join('')}</tbody></table></section>
  <section><h2>Look around from home</h2><ul class="list">${[['Homes for sale now on PropertyGuru', `https://www.google.com/search?q=site%3Apropertyguru.com.my+for+sale+${ask}`], ['Homes for sale now on iProperty', `https://www.google.com/search?q=site%3Aiproperty.com.my+for+sale+${ask}`],
    ['Map and Street View', `https://www.google.com/maps/search/?api=1&query=${ask}`], ['Video tours', `https://www.youtube.com/results?search_query=${ask}`], ['Flood or landslide news', `https://www.google.com/search?q=${ask}+flood+OR+landslide+OR+banjir`]].map(([t, u]) => `<li><a class="pick" href="${u}" target="_blank" rel="noopener">${t}</a></li>`).join('')}</ul>
  <p class="soft" style="margin-top:12px">Listing sites show asking prices, which are often higher than what homes sell for.</p></section>`;
  $('#stype')?.addEventListener('change', (e) => { schemeType = Number(e.target.value); scheme(i); });
  $('#tocheck').addEventListener('click', () => { Object.assign(st.check, { scheme: keyOf(i), type: schemeType, size: Math.round(median(sizes)), built: '', ask: '', done: false }); save(); });
  chart($('#chart'), all, high);
}
let chartWatch;
function chart(box, sales, high) {
  chartWatch?.disconnect();
  const draw = () => {
    const W = box.clientWidth, H = 250, L = 58, B = 26, T = 10; if (!W) return;
    const p = sales.map((s) => s[S.price]).sort((a, b) => a - b), cap = p[Math.ceil(p.length * 0.98) - 1] * 1.08;
    const raw = cap / 4, mag = 10 ** Math.floor(Math.log10(raw)), stepv = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= raw), top = stepv * 4;
    const x = (ym) => L + 6 + ((ym - D.meta.from) / Math.max(1, D.meta.to - D.meta.from)) * (W - L - 14), y = (v) => T + (1 - Math.min(v, top) / top) * (H - T - B);
    let o = ''; for (let k = 0; k <= 4; k++) o += `<line class="g" x1="${L}" x2="${W}" y1="${y(k * stepv)}" y2="${y(k * stepv)}"/><text x="${L - 6}" y="${y(k * stepv) + 4}" text-anchor="end">${k * stepv >= 1e6 ? +(k * stepv / 1e6).toFixed(2) + 'm' : Math.round(k * stepv / 1000) + 'k'}</text>`;
    const y0 = Math.floor(D.meta.from / 12), y1 = Math.floor(D.meta.to / 12);
    for (let yr = y0; yr <= y1; yr++) o += `<text x="${x(yr * 12) - (yr === y0 ? 4 : 0)}" y="${H - 6}">${yr}</text>`;
    o += sales.map((s, n) => `<circle class="d" data-n="${n}" cx="${x(s[S.ym]).toFixed(1)}" cy="${y(s[S.price]).toFixed(1)}" r="4.5"/>`).join('');
    for (let yr = y0; yr <= y1; yr++) { const g = sales.filter((s) => Math.floor(s[S.ym] / 12) === yr); if (g.length >= 3) { const m = y(median(g.map((s) => s[S.price]))); o += `<line class="m" x1="${x(yr * 12)}" x2="${x(Math.min(yr * 12 + 11, D.meta.to))}" y1="${m}" y2="${m}"/>`; } }
    box.innerHTML = `<svg role="img" aria-label="Sale prices over time. The latest sales are listed in the table below.">${o}</svg>`;
  };
  const pick = (e) => {
    const b = box.getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top; let best, bd = 900;
    for (const c of box.querySelectorAll('.d')) { const d = (c.getAttribute('cx') - px) ** 2 + (c.getAttribute('cy') - py) ** 2; if (d < bd) { bd = d; best = c; } }
    if (!best) return; box.querySelector('.on')?.classList.remove('on'); best.classList.add('on');
    const s = sales[best.dataset.n]; $('#tip').textContent = `${month(s[S.ym])}: ${rm(s[S.price])}, ${Math.round(s[S.area] * SQFT).toLocaleString()} sq ft${high && s[S.level] ? `, floor ${s[S.level]}` : ''}`;
  };
  box.onclick = pick; box.onpointermove = (e) => e.pointerType === 'mouse' && pick(e);
  chartWatch = new ResizeObserver(draw); chartWatch.observe(box);
}

/* Offer */
const VERDICT = {
  suspicious: ['Much cheaper than usual', 'Homes like this rarely sell so low. It could be damage, unpaid bills, an auction, a price-controlled unit or a fake listing.'],
  low: ['Priced below similar sales', 'This looks good value if the condition is fine.'],
  fair: ['Fair asking price', 'It is in line with similar sales. You can still start lower.'],
  upper: ['Asking a little high', 'It is above the middle of similar sales. Ask what justifies it, such as a renovation or a better floor.'],
  high: ['Asking too much', 'Similar homes have sold for clearly less.'],
  none: ['No asking price given', 'Add it to see if the seller’s price is fair.'],
};
// One recommendation from both the price and the budget. The second value colours the heading.
const CALL = {
  over: ['Too expensive for your budget', 'no', 'Leave this one, even if the price is fair. A sensible opening offer is already more than you can afford.'],
  careful: ['Be careful with this one', 'no', 'The price fits your budget, but it is strangely low. Find out why before you offer or pay anything.'],
  lowonly: ['Only if you get it cheaply', '', 'You can afford a low offer, but not the usual price for this home. If the seller won’t come down, walk away.'],
  haggle: ['Worth trying, if the price comes down', '', 'You can afford what this home is likely worth. Do not pay what the seller is asking.'],
  tight: ['Possible, but tight for you', '', 'The price is reasonable and fits today. If loan rates rise by 1 point, the instalment would go over your limit.'],
  go: ['Worth pursuing', 'yes', 'The price is reasonable and it fits your budget, even if loan rates rise by 1 point.'],
};
const GRADE = { good: 'Good evidence', fair: 'Fair evidence', weak: 'Weak evidence' };
const targetOf = (c) => { const id = idOf.get(c.scheme); return id === undefined || c.type === '' || !num(c.size) ? null : { scheme: id, type: Number(c.type), area: num(c.size) / SQFT, floor: num(c.built) / SQFT }; };
const callOf = (d) => (d.call === 'price' ? [VERDICT[d.verdict][0], { suspicious: 'no', high: 'no', low: 'yes', fair: 'yes' }[d.verdict] || '', VERDICT[d.verdict][1]] : d.call === 'go' && d.verdict === 'none' ? ['Fits your budget', 'yes', 'You can afford what this home is likely worth. Add the asking price to finish the advice.'] : CALL[d.call]);
const share = (x) => Math.round(x * 100) + '%';
const blocked = (a, b) => [a.over ? `the instalment would be about ${rm(a.over)} a month over ${a.bySpend ? 'what your living costs leave' : 'your limit'}` : '', a.short ? `you would be about ${rm(a.short)} short in cash, with your emergency fund kept aside` : ''].filter(Boolean).join(', and ');

function budgetLine(price) {
  const b = myBudget(); if (!b) return '<p class="note"><a href="#plan">Add your details</a> to see if you can afford a home here.</p>';
  const a = assess(price, b);
  return `<p class="note"><b>${a.fits ? (a.tight ? 'Fits your budget, but tight.' : 'Fits your budget.') : 'Over your budget.'}</b> At this price you would pay about ${rm(a.monthly)} a month and need about ${rm(a.cash)} in cash, with ${100 - a.loanPct}% down.${a.fits ? '' : ` That means ${blocked(a, b)}.`}</p>`;
}
// The heading, the reasons and the price scale. Used for a new check and for a saved home.
function adviceTop(e, ask, d) {
  const [head, tone, text] = callOf(d), b = myBudget(), gap = ask ? ask / e.mid - 1 : 0, a = d.need || d.at?.aim;
  return `<h2>${head}</h2><p>${text}</p><ul class="why">
  <li><b>The price: ${VERDICT[d.verdict][0].toLowerCase()}</b>${ask ? `${rm(ask)} is ${gap >= 0.005 ? pct(gap) + ' above' : gap <= -0.005 ? pct(gap) + ' below' : 'the same as'} our middle estimate of about ${rm(roundTo(e.mid))}.` : `Our middle estimate is about ${rm(roundTo(e.mid))}.`}</li>
  ${b ? `<li><b>Your budget: ${a.fits ? (a.tight ? 'fits, but tight' : 'fits') : 'does not fit'}</b>${a.fits ? `At ${rm(a.price)}, the instalment is about ${rm(a.monthly)} a month. ${b.debts ? "With your other loans that" : "That"} is ${share(a.share)} of your pay, and your limit is ${b.dsr}%. With ${100 - a.loanPct}% down, you would have about ${rm(a.left)} left on top of your emergency fund.` : `Even at ${rm(a.price)}, ${blocked(a, b)}.`}</li>`
    : '<li><b>Your budget: not included yet</b>Without it, this only judges the seller’s price, not whether you can afford it.</li>'}</ul>${scale(e, ask)}`;
}
function planBox(d) {
  const p = d.plan; if (!p) return '';
  return `<div class="plan"><div><strong>${rm(p.open)}</strong><small>Open here. Expect a counter-offer.</small></div><div><strong>${rm(p.aim)}</strong><small>Aim to agree at or below this.</small></div><div><strong>${rm(p.stop)}</strong><small>Stop here and walk away above it.</small></div></div>
  ${p.limited ? '<p class="note">The stop price is set by your budget, not by the home’s value. Another buyer may be able to pay more. Do not stretch to match them.</p>' : ''}`;
}
function moneyBox(d, ask) {
  if (!d.at) return '';
  const cols = d.call === 'over' ? [['Lowest sensible offer', d.at.open]] : [['Opening', d.at.open], ['Aim', d.at.aim]]; if (d.at.ask) cols.push(['Asking', d.at.ask]);
  const b = myBudget(), row = (t, fn) => `<tr><td>${t}</td>${cols.map(([, a]) => `<td class="num">${fn(a)}</td>`).join('')}</tr>`, n = (v) => Math.round(v).toLocaleString();
  return `<section><h2>What it means for your money</h2><table class="money"><thead><tr><th>In RM</th>${cols.map(([t]) => `<th class="num">${t}</th>`).join('')}</tr></thead><tbody>
  ${row('Price', (a) => n(a.price))}${row('Down payment', (a) => `${100 - a.loanPct}%`)}${row('Instalment a month', (a) => n(a.monthly))}${row(`Share of your pay, all loans (limit ${b.dsr}%)`, (a) => `<span class="${a.fitsPay ? '' : 'bad'}">${share(a.share)}</span>`)}${row('Cash to have by signing day', (a) => n(a.u.signing))}${row('Cash needed in all', (a) => n(a.cash))}${row('Left, on top of your emergency fund', (a) => (a.fitsCash ? n(a.left) : `<span class="bad">short ${n(a.short)}</span>`))}</tbody></table>
  ${d.gapCash > 5000 ? `<p class="note">If you paid the full asking price and the bank valued the home at our estimate, you would need about ${rm(d.gapCash)} more in cash. Banks lend on the lower of the two figures.</p>` : ''}
  <p class="soft" style="margin-top:12px">Based on <a href="#details">your details</a>.</p></section>${helpBox(ask || d.plan?.aim || cols[0][1].price, b)}`;
}
// What government help is worth at one price, and the cost of being just above a limit.
const helpWorth = (list) => list.reduce((t, h) => t + (h.status === 'yes' ? h.worth : 0), 0);
function capNote(price, b) {
  const c = capCost(price, b, assess(price, b).loanPct); if (!c) return '';
  const over = price - c.cap;
  return `<p class="note"><b>${rm(over)} above a government limit.</b> At ${rm(c.cap)} or less you would save about ${rm(c.extra)} more in duty and tax.${c.cap === 500000 && c.worst - c.extra > 1000 ? ` If the 2027 discount turns out not to cover homes bought from an owner, that grows to about ${rm(c.worst)}.` : ''} Try to agree a price at or below ${rm(c.cap)}. The bank or LHDN may still value the home higher.</p>`;
}
function helpBox(price, b) {
  const list = helpFor(price, b, assess(price, b).loanPct).filter((h) => h.id === 'stamp' || h.id === 'tax' || h.id === 'epf');
  return `<section><h2>Help you could get at ${rm(price)}</h2><ul class="why">${list.map((h) => `<li><b>${h.name}</b>${MARK[h.status]} ${h.short}</li>`).join('')}</ul>${capNote(price, b)}<p><a href="#help-${Math.round(price)}">See all the help and the rules</a></p></section>`;
}
const MARK = { yes: '<span class="ok">Yes.</span>', maybe: '<span class="may">Maybe.</span>', ask: '<span class="may">Need a detail.</span>', no: '<span class="bad">No.</span>' };
const homesButton = '<div class="acts"><button class="main" data-afford>Show homes I can afford</button></div>';

function check() {
  const c = st.check, id = idOf.get(c.scheme), land = c.type !== '' && !isHighRise(Number(c.type));
  view.innerHTML = `<section><h1>Should I buy it, and what should I offer?</h1>${id === undefined ? `<p>First, find the scheme or building named in the listing.</p>
  <form id="ff" class="find"><label for="cs">Scheme or building<input id="cs" type="search" enterkeyhint="search" autocomplete="off" placeholder="For example, Skyridge"></label><button class="main">Search</button></form><p class="hint" id="fh" role="status"></p><ul class="list" id="hits"></ul>`
    : `<p>Copy the size and asking price from the listing, then tap the button.</p><div class="chosen"><div><b>${esc(nameOf(id))}</b><br><small>${esc(areaOf(id))}</small></div><button id="chg">Change</button></div>
  <form id="cf" style="margin-top:16px"><div class="grid"><label class="wide" for="ct">Kind of home<select id="ct">${opts(typesIn(id).map(([t, n]) => [t, `${TYPE[t]} (${n} sales)`]), c.type)}</select></label>
  ${field('cz', land ? 'Land size (sq ft)' : 'Size (sq ft)', c.size)}${land ? field('cb', 'Built-up (sq ft)', c.built, 'Optional') : ''}${field('ca', 'Asking price (RM)', c.ask)}<button class="main full wide">Check this home</button></div><p class="hint" id="ch" role="status"></p></form>`}</section><div id="ans"></div>`;
  $('#ff')?.addEventListener('submit', (e) => {
    e.preventDefault(); const raw = $('#cs').value.trim(), w = raw.toUpperCase().split(/\s+/).filter(Boolean), out = $('#hits'), say = $('#fh');
    if (w.join('').length < 2) { out.innerHTML = ''; say.textContent = 'Type at least 2 letters of the name.'; return; }
    const all = D.schemes.map((s, i) => i).filter((i) => w.every((k) => D.schemes[i][2].includes(k))).sort((x, y) => byScheme[y].length - byScheme[x].length), hit = all.slice(0, 20);
    say.textContent = all.length ? `${all.length} found for “${raw}”${all.length > 20 ? ', showing the 20 with most sales' : ''}. Tap yours.` : `Nothing found for “${raw}”.`;
    out.innerHTML = hit.map((i) => `<li><button type="button" class="pick" data-i="${i}"><b>${esc(nameOf(i))}</b><small class="num">${byScheme[i].length} sales</small><small>${esc(areaOf(i))}</small></button></li>`).join('') || '<li><p style="margin:10px 0">Try part of the name. Very new or rarely sold buildings may not be in the records.</p></li>';
    reveal(say);
  });
  $('#hits')?.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b) return; const i = Number(b.dataset.i); Object.assign(c, { scheme: keyOf(i), type: typesIn(i)[0][0], size: '', built: '', ask: '', done: false }); save(); check(); $('#cz').focus(); });
  $('#chg')?.addEventListener('click', () => { Object.assign(c, blank().check); save(); check(); $('#cs').focus(); });
  $('#ct')?.addEventListener('change', (e) => { Object.assign(c, { type: Number(e.target.value), built: '', done: false }); save(); check(); });
  $('#cf')?.addEventListener('input', (e) => { if (e.target.id === 'ct') return; c.size = $('#cz').value; c.built = $('#cb')?.value || ''; c.ask = $('#ca').value; if (c.done) { c.done = false; $('#ans').innerHTML = ''; $('#ch').textContent = 'Details changed. Tap Check this home.'; } save(); });
  $('#cf')?.addEventListener('submit', (e) => { e.preventDefault(); if (!num(c.size)) { $('#ch').textContent = 'Enter the size in square feet first.'; $('#cz').focus(); return; } $('#ch').textContent = ''; c.done = true; save(); answer(); reveal($('#ans')); });
  if (c.done) answer();
}
function scale(e, ask) {
  const lo = Math.min(e.low, ask || e.low) * 0.93, hi = Math.max(e.high, ask || e.high) * 1.07, x = (v) => ((v - lo) / (hi - lo)) * 100, keep = (v) => Math.max(14, Math.min(86, x(v)));
  return `<div class="scale" role="img" aria-label="Likely range ${rm(e.low)} to ${rm(e.high)}${ask ? `, asking ${rm(ask)}` : ''}"><i></i><i class="in" style="left:${x(e.low)}%;right:${100 - x(e.high)}%"></i>
  <span class="lab" style="left:${keep(e.low)}%">${rmk(e.low)}</span><span class="lab" style="left:${Math.max(keep(e.low) + 28, keep(e.high))}%">${rmk(e.high)}</span>${ask ? `<u style="left:${x(ask)}%"></u><span class="ask" style="left:${Math.max(20, Math.min(80, x(ask)))}%">Asking ${rmk(ask)}</span>` : ''}</div>`;
}
function answer() {
  const c = st.check, t = targetOf(c), box = $('#ans');
  if (!t) { box.innerHTML = ''; return; }
  const e = estimate(D, t), ask = num(c.ask);
  if (!e) { box.innerHTML = `<section class="verdict"><h2>Not enough similar sales</h2><p>There are too few past sales of this kind and size to give an honest price. Check that the size is in square feet. If it is right, ask a bank or a registered valuer.</p></section>${ask ? `<section><h2>Can you afford the asking price?</h2>${budgetLine(ask)}</section>` : ''}`; return; }
  const b = myBudget(), d = advise(e, ask, b), name = nameOf(t.scheme), B = st.budget;
  const offer = d.plan && `Hi, I am interested in the ${TYPE[t.type].toLowerCase()} at ${name} (${num(c.size).toLocaleString()} sq ft${ask ? `, listed at ${rm(ask)}` : ''}).\n\nBased on recent recorded sales of similar homes there, I would like to offer ${rm(d.plan.open)}, subject to my loan approval and a viewing.\n\nI prefer to discuss by message. Could you pass this to the owner and let me know? Thank you.`;
  const first = `Hi, I saw your listing at ${name}${ask ? ` for ${rm(ask)}` : ''}. Is it still available? I prefer WhatsApp to calls. Could you please send me:\n\n1. A video walk-through, including taps, ceilings and the view\n2. Freehold or leasehold, and the years left\n3. ${isHighRise(t.type) ? 'The monthly maintenance fee, and whether any bills are unpaid' : 'Any extension or renovation, and whether it was approved'}\n4. Whether the ${isHighRise(t.type) ? 'strata' : 'individual'} title is issued\n5. How long it has been for sale, and why the owner is selling\n6. Your REN number\n\nThank you.`;
  box.innerHTML = `<section class="verdict" data-v="${callOf(d)[1]}">${adviceTop(e, ask, d)}
  <p><b>${GRADE[e.grade]}:</b> ${e.count} sales ${e.sameScheme ? `in ${esc(name)}` : 'nearby, not in this scheme'}, within ${Math.round(e.size * 100)}% of this size, over ${e.months < 70 ? e.months + ' months' : 'all years'}.</p>${d.call === 'over' ? homesButton : ''}</section>
  ${b ? '' : `<section><h2>Can you afford it?</h2><p>Add these three numbers and the advice above will change to fit you. They stay on this device. For better advice, <a href="#details">fill in all your details</a>.</p><form id="qb"><div class="grid">${field('qi', 'Monthly take-home pay (RM)', B.income)}${field('qd', 'Monthly loan payments now (RM)', B.debts)}${field('qs', 'Cash savings (RM)', B.cash, 'Enter all of it. We keep an emergency fund aside for you', 'wide')}<button class="main full wide">Include my details</button></div><p class="hint" id="qh" role="status"></p></form></section>`}
  ${moneyBox(d, ask)}
  <section><h2>${d.plan ? 'Your offer plan' : 'No offer plan for this one'}</h2>${d.plan ? planBox(d) : '<p>We do not suggest an offer, because even a low one would go over your budget. A very low offer is unlikely to be accepted.</p>'}
  ${d.plan?.far ? '<p class="note">The opening offer is more than 20% under the asking price. The seller may ignore it. That is fine: it tells you they are not ready to sell at a market price.</p>' : ''}
  ${t.type === 2 || t.type === 10 ? '<p class="note">Low-cost homes can have rules on who may buy and when they can be resold. Have a lawyer confirm that you qualify before you pay anything.</p>' : ''}
  <p class="soft">When we tested the price estimate on the past year’s sales, half were within about 12% of the real price, and 4 in 5 within about 23%. It cannot see condition, renovation, view or tenure problems, so lower your offer for repairs.</p>
  <div class="acts"><button class="${d.plan ? 'main' : ''}" id="keep">Save this home</button></div></section>
  <section><h2>Messages you can copy</h2><h3>First questions</h3><pre id="m1">${esc(first)}</pre><button data-copy="m1">Copy questions</button>${offer ? `<h3 style="margin-top:24px">Your offer</h3><pre id="m2">${esc(offer)}</pre><button data-copy="m2">Copy offer</button>` : ''}</section>
  <section><h2>Sales behind this estimate</h2><table><thead><tr><th>Month</th>${e.sameScheme ? '' : '<th>Scheme</th>'}<th class="num">Size</th><th class="num">Price</th></tr></thead><tbody>${e.sales.slice(0, 15).map((s) => `<tr><td>${month(s[S.ym])}</td>${e.sameScheme ? '' : `<td>${esc(nameOf(s[S.scheme]))}</td>`}<td class="num">${Math.round(s[S.area] * SQFT).toLocaleString()} sq ft</td><td class="num">${rm(s[S.price])}</td></tr>`).join('')}</tbody></table>${e.count > 15 ? `<p class="soft" style="margin-top:10px">Showing the latest 15 of ${e.count}.</p>` : ''}</section>`;
  $('#qb')?.addEventListener('submit', (ev) => { ev.preventDefault(); Object.assign(B, { income: $('#qi').value, debts: $('#qd').value, cash: $('#qs').value }); save(); if (!myBudget()) { $('#qh').textContent = 'Enter both your pay and your savings.'; return; } answer(); reveal(box); toast('Advice updated for you'); });
  $('#keep').addEventListener('click', () => {
    if (!ask) return toast('Add the asking price first');
    st.homes.unshift({ id: Date.now().toString(36), key: c.scheme, type: t.type, size: num(c.size), built: num(c.built), label: '', link: '', notes: '', asks: [[today(), ask]], checks: {}, seen: D.meta.to, seenCount: byScheme[t.scheme].filter((s) => s[S.type] === t.type).length });
    save(); go('saved'); toast(storeOk ? 'Saved on this device' : 'Kept until you close this page');
  });
}

/* Saved */
const homeEst = (h) => { const t = targetOf({ scheme: h.key, type: h.type, size: h.size, built: h.built }); return t && estimate(D, t); };
const fresh = (h) => { const id = idOf.get(h.key); return id === undefined ? 0 : Math.max(0, byScheme[id].filter((s) => s[S.type] === h.type).length - (h.seenCount || 0)); };
const homeName = (h) => h.label || title(h.key.split('|').slice(2).join('|'));
function saved() {
  view.innerHTML = `<section><h1>Homes you are following</h1>${st.homes.length ? `<ul class="list">${st.homes.map((h) => { const e = homeEst(h), a = h.asks.at(-1)[1], f = h.asks[0][1], d = e && advise(e, a, myBudget()), n = fresh(h);
    return `<li><a class="pick" href="#home-${h.id}"><b>${esc(homeName(h))}</b><b class="num">${rm(a)}</b><small>${TYPE[h.type]}, ${h.size.toLocaleString()} sq ft${n ? `. <b>${n} new sale${n > 1 ? 's' : ''} recorded</b>` : ''}</small><small class="num">${a !== f ? `${a < f ? 'down' : 'up'} ${pct(a / f - 1)}` : ''}</small><small><b>${d ? callOf(d)[0] : 'Too few sales to judge'}</b></small><small class="num">${d?.plan ? 'open at ' + rmk(d.plan.open) : ''}</small></a></li>`; }).join('')}</ul>`
    : `<p>Nothing saved yet. When you find a listing you like, check it in Offer and tap “Save this home”. You can then record price changes, tick off checks and see new sales in the same scheme.</p><div class="acts"><a class="btn main" href="#check">Check a home</a></div>`}</section>
  <section><h2>Back up your list</h2><p class="soft">${storeOk ? 'Your homes and details are stored only in this browser. Clearing browser data deletes them, and your phone and laptop each keep their own.' : 'This browser is blocking storage, so your list will be lost when you close the page.'}</p>
  <label class="tick"><input type="checkbox" id="bm">Include my pay and savings in the backup</label><p class="soft" style="margin-top:10px">A backup is plain text. If you paste it into email, chat or an online note, that service gets a copy.</p><div class="acts"><button id="bk">Copy backup</button><button id="rs">Restore</button></div><div id="rbox"></div></section>`;
  $('#bk').addEventListener('click', () => { const { budget: money, ...rest } = st, all = $('#bm').checked; copy(JSON.stringify(all ? st : rest), all ? 'Backup copied, with your money details' : 'Backup copied, without money details'); });
  $('#rs').addEventListener('click', () => { $('#rbox').innerHTML = '<label for="rt">Paste your backup here<textarea id="rt" rows="4"></textarea></label><p class="soft">This replaces the homes you have now. Your pay and savings change only if the backup has them.</p><button id="rgo">Replace my list</button>';
    $('#rgo').addEventListener('click', () => { try { const o = JSON.parse($('#rt').value); if (!Array.isArray(o.homes)) throw 0; st = merge(o.budget ? o : { ...o, budget: st.budget }); save(); saved(); toast('Backup restored'); } catch { toast('That is not a PropAgent backup'); } }); });
}
function home(id) {
  const h = st.homes.find((x) => x.id === id); if (!h) return go('saved');
  const sid = idOf.get(h.key), e = homeEst(h), a = h.asks.at(-1)[1], d = e && advise(e, a, myBudget()), n = fresh(h), latest = sid === undefined ? [] : byScheme[sid].filter((s) => s[S.type] === h.type).slice(0, 5);
  const box = (k) => CHECKS.map(([w, t], i) => (w === k ? `<label class="tick"><input type="checkbox" data-c="${i}"${h.checks[i] ? ' checked' : ''}>${t}</label>` : '')).join('');
  const link = /^https?:\/\//i.test(h.link) ? h.link : '';
  view.innerHTML = `<section><p><a href="#saved">Saved homes</a></p><h1>${esc(homeName(h))}</h1><p class="soft">${TYPE[h.type]}, ${h.size.toLocaleString()} sq ft${sid === undefined ? '' : `. <a href="#scheme-${sid}">See the scheme</a>`}</p>
  <p class="soft" style="margin:0">Asking price</p><div class="big">${rm(a)}</div></section>
  ${d ? `<section class="verdict" data-v="${callOf(d)[1]}">${adviceTop(e, a, d)}${planBox(d)}${d.call === 'over' ? homesButton : ''}</section>${moneyBox(d, a)}` : `<section><p>Too few similar sales to estimate a price.</p>${budgetLine(a)}</section>`}
  <section><h2>Asking price history</h2><table><tbody>${[...h.asks].reverse().map(([d, v]) => `<tr><td>${esc(d)}</td><td class="num">${rm(v)}</td></tr>`).join('')}</tbody></table>
  <div class="grid" style="margin-top:14px">${field('na', 'New asking price (RM)', '')}<button id="addask">Add price</button></div><p class="soft" style="margin-top:10px">Check the listing every week or two. A seller who cuts the price is more open to an offer.</p></section>
  <section><h2>${n ? `${n} new sale${n > 1 ? 's' : ''} since you last looked` : 'Latest sales in this scheme'}</h2><table><tbody>${latest.map((s) => `<tr><td>${month(s[S.ym])}</td><td class="num">${Math.round(s[S.area] * SQFT).toLocaleString()} sq ft</td><td class="num">${rm(s[S.price])}</td></tr>`).join('')}</tbody></table></section>
  <section><h2>Checks you can do from home</h2>${box('far')}<h2 style="margin-top:26px">Checks that need a person there</h2><p class="soft">Do not sign or pay a deposit until these are done, or the offer letter says you get the money back if they fail.</p>${box('near')}</section>
  <section><h2>Your notes</h2><div class="grid"><label class="wide" for="hl">Your name for this home<input id="hl" autocomplete="off" value="${esc(h.label)}"></label><label class="wide" for="hu">Listing link<input id="hu" type="url" autocomplete="off" value="${esc(h.link)}"></label><label class="wide" for="hn">Notes<textarea id="hn" rows="4">${esc(h.notes)}</textarea></label></div>${link ? `<p style="margin-top:12px"><a href="${esc(link)}" target="_blank" rel="noopener">Open the listing</a></p>` : ''}
  <div class="acts"><button class="danger" id="del">Remove this home</button></div></section>`;
  if (n) { h.seenCount = byScheme[sid].filter((s) => s[S.type] === h.type).length; save(); }
  $('#addask').addEventListener('click', () => { const v = num($('#na').value); if (v < 10000) return toast('Enter the full price, such as 450000'); h.asks.push([today(), v]); save(); home(id); toast('Price added'); });
  view.querySelectorAll('[data-c]').forEach((c) => c.addEventListener('change', () => { h.checks[c.dataset.c] = c.checked; save(); }));
  for (const [q, k] of [['#hl', 'label'], ['#hu', 'link'], ['#hn', 'notes']]) $(q).addEventListener('input', (ev) => { h[k] = ev.target.value; save(); });
  let armed; $('#del').addEventListener('click', (ev) => { if (!armed) { armed = true; ev.target.textContent = 'Tap again to remove'; return; } st.homes = st.homes.filter((x) => x !== h); save(); go('saved'); toast('Removed'); });
}

/* Plan */
const PRIVATE = '<p class="soft">Your details stay in this browser on this device. The app has no account and no server, and it never sends them anywhere.</p>';
const table = (rows) => `<table><tbody>${rows.map(([t, v, c]) => `<tr${c ? ` class="${c}"` : ''}><td>${t}</td><td class="num">${v}</td></tr>`).join('')}</tbody></table>`;

function details() {
  const b = st.budget, first = !myBudget(), tick = (id, t) => `<label class="tick wide"><input type="checkbox" id="${id}"${b[id] ? ' checked' : ''}>${t}</label>`;
  const pick = (id, label, o, hint = '') => `<label for="${id}">${label}${hint ? `<small>${hint}</small>` : ''}<select id="${id}">${opts(o.some(([v]) => String(v) === String(b[id])) ? o : [...o, [b[id], b[id]]], b[id])}</select></label>`;
  view.innerHTML = `${first ? `<div class="hero"><div><h1>Your first home in Penang, planned with you</h1><p>Tell the app about your pay and savings. You get a price limit, the government help that fits you, and a list of what to do next.</p>${houses()}</div></div>` : ''}
  <section>${first ? '' : '<p><a href="#plan">Back to my plan</a></p><h1>My details</h1>'}${PRIVATE}<form id="df">
  <fieldset><legend>About you</legend><div class="grid">${field('age', 'Your age', b.age, 'The loan must usually end by 70')}${pick('job', 'Your work', [['salary', 'Private job with payslip'], ['gov', 'Government staff'], ['self', 'Self-employed or gig']])}
  ${tick('joint', 'I am buying with someone. I will add both our figures together below')}${tick('citizen', 'I am a Malaysian citizen')}${tick('firstHome', 'I have never owned a home, not even a share, an inherited home or a gift')}${tick('penang', 'I am registered to vote in Penang, and I was born, live or work here')}</div></fieldset>
  <fieldset><legend>Every month</legend><div class="grid">${field('income', 'Take-home pay (RM)', b.income, 'After EPF and tax')}${field('gross', 'Pay before deductions (RM)', b.gross, 'Government help uses this')}${field('debts', 'Loan payments (RM)', b.debts, 'Car, study, cards')}${field('spend', 'Living costs (RM)', b.spend, 'Without loan payments')}${field('saveMonthly', 'What you save each month (RM)', b.saveMonthly, 'Shows what waiting would do', 'wide')}</div></fieldset>
  <fieldset><legend>Your savings</legend><p class="soft">Enter everything, even your emergency money. The app keeps an emergency fund aside for you.</p><div class="grid">${field('cash', 'Ready cash (RM)', b.cash, 'Savings accounts, and money you can take out any day', 'wide')}</div>
  <div id="fds" style="margin-top:14px">${b.fds.map((f, i) => `<div class="row2"><label for="fa${i}">Fixed deposit${i ? ` ${i + 1}` : ''} (RM)<input id="fa${i}" data-f="${i}" data-k="amount" inputmode="decimal" autocomplete="off" value="${esc(f.amount)}"></label><label for="fd${i}">Ends on<input id="fd${i}" data-f="${i}" data-k="date" type="date" value="${esc(f.date)}"></label></div>`).join('')}</div><button type="button" class="plain" id="addfd">Add another fixed deposit</button>
  <div class="grid">${field('shares', 'Shares and funds (RM)', b.shares, 'Value today, if you would sell them')}${field('epf', 'EPF Akaun Sejahtera (RM)', b.epf, 'The old Account 2. See i-Akaun')}</div></fieldset>
  <fieldset><legend>The home</legend><div class="grid">${field('target', 'Price you have in mind (RM)', b.target, 'Optional')}${pick('when', 'When you hope to sign', [[1, 'As soon as possible'], [3, 'In about 3 months'], [6, 'In about 6 months'], [12, 'In about 1 year'], [24, 'In about 2 years']])}${field('extras', 'Repairs, furniture, moving (RM)', b.extras, 'Our rough guess. Older homes need more', 'wide')}</div></fieldset>
  <details><summary>Choices the app made for you</summary><div class="grid">${pick('months', 'Emergency fund', [[3, '3 months'], [6, '6 months'], [9, '9 months'], [12, '12 months']])}${pick('dsr', 'Pay used for all loans', [[30, '30%, very safe'], [35, '35%'], [40, '40%, balanced'], [45, '45%'], [50, '50%, stretched'], [60, '60%, risky']], 'Take-home pay')}
  ${pick('loanPct', 'Down payment', [['auto', 'Smallest that fits'], [90, '10%'], [80, '20%'], [70, '30%']])}${field('rate', 'Loan interest (% a year)', b.rate, 'Our guess. Use a bank’s quote')}${field('years', 'Loan length (years)', b.years, 'Empty means the longest')}${field('shareCut', 'Shares may fall by (%)', b.shareCut, 'We count them lower')}</div></details>
  <button class="main full" style="margin-top:18px">Show my plan</button><p class="hint" id="dh" role="status"></p></form></section>
  ${first ? '<section><h2>Only want to look at prices?</h2><p>You can search past sales without entering anything.</p><div class="acts"><a class="btn" href="#explore">Search prices</a></div></section>' : ''}`;
  const read = () => {
    for (const k of ['age', 'job', 'income', 'gross', 'debts', 'spend', 'saveMonthly', 'cash', 'shares', 'epf', 'target', 'when', 'extras', 'months', 'dsr', 'loanPct', 'rate', 'years', 'shareCut']) b[k] = $('#' + k).value;
    for (const k of ['joint', 'citizen', 'firstHome', 'penang']) b[k] = $('#' + k).checked;
    view.querySelectorAll('[data-f]').forEach((e) => { b.fds[e.dataset.f][e.dataset.k] = e.value; }); save();
  };
  $('#df').addEventListener('input', read);
  $('#addfd').addEventListener('click', () => { read(); b.fds.push({ amount: '', date: '' }); save(); const y = view.scrollTop; details(); view.scrollTop = y; $(`#fa${b.fds.length - 1}`).focus(); });
  $('#df').addEventListener('submit', (e) => {
    e.preventDefault(); read(); const n = budgetNow();
    const bad = !n.income ? ['income', 'Enter your take-home pay.'] : !n.early ? ['cash', 'Enter at least one kind of savings.'] : n.age && (n.age < 18 || n.age >= 70) ? ['age', 'Check your age. Banks lend to people from 18, and the loan must usually end by 70.'] : n.gross && n.gross < n.income ? ['gross', 'Pay before deductions should be higher than your take-home pay.'] : null;
    if (bad) { $('#dh').textContent = bad[1]; $('#' + bad[0]).focus(); return; }
    delete b.moved; b.fds = b.fds.filter((f) => num(f.amount)); if (!b.fds.length) b.fds = blank().budget.fds; save(); go('plan'); toast('Your plan is ready');
  });
}

const aimOf = (b, m) => b.target || m.max || 300000;
// How many schemes have a middle price this buyer can pay.
function reach(b) {
  const all = D.schemes.map((s, i) => midOf(i, 'all')).filter((r) => r && !r.thin), can = all.filter((r) => assess(r.m, b).fits), isl = can.filter((r) => island(r.i)).length;
  return `<p>You can afford the middle price in <b>${can.length} of ${all.length}</b> active schemes: ${isl} on the island and ${can.length - isl} on the mainland.</p>`;
}
// Real changes and what each would do to the highest price.
function raise(b, m) {
  const tries = [];
  if (b.debts > 0) tries.push([`Clear your current loans (${rm(b.debts)} a month)`, { ...b, debts: 0 }]);
  tries.push(['Save another RM 10,000', { ...b, early: b.early + 10000 }], ['Add RM 500 a month of pay, such as a joint buyer', { ...b, income: b.income + 500 }]);
  if (b.saveMonthly) for (const n of [6, 12, 24]) tries.push([`Keep saving ${rm(b.saveMonthly)} a month for ${n} months`, { ...b, early: b.early + n * b.saveMonthly }]);
  return `<section><h2>What would raise your limit</h2>${table(tries.map(([t, x]) => [t, maxPrice(x).max - m.max]).map(([t, v]) => [t, v > 0 ? '+ ' + rm(v) : v < 0 ? '- ' + rm(-v) : 'no change']))}<p class="soft" style="margin-top:12px">Waiting also has a cost if prices or loan rates rise. We do not predict either.</p></section>`;
}
const helpRow = (h) => `<details class="help"><summary><b>${h.name}</b>${MARK[h.status]} <span>${h.short}</span></summary><p>${h.why}</p><p><b>Until when:</b> ${h.ends}</p><p><b>Who to ask:</b> ${h.ask}</p><p class="soft">Source: ${h.src.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`).join(', ')}. Checked ${CHECKED}.</p></details>`;

function plan() {
  const b = myBudget(); if (!b) return details();
  const m = maxPrice(b); if (m.max < 50000) m.max = 0; // too low for any real home
  const price = aimOf(b, m), a = assess(price, b), list = helpFor(price, b, a.loanPct), worth = helpWorth(list), maybe = list.filter((h) => h.status === 'maybe' && h.worth).reduce((t, h) => t + h.worth, 0);
  const n = !a.fits && b.saveMonthly ? monthsTo(price, b, b.saveMonthly) : null, need = blocked(a, b);
  const [head, tone, text] = !m.max ? ['Not ready to buy yet', 'no', `Today ${m.limit === 'income' ? (a.bySpend ? 'your living costs and loans leave too little of your pay for an instalment' : 'your pay and current loans leave too little room for an instalment') : 'your savings do not cover a down payment, the fees and an emergency fund together'}. That is useful to know before you commit. The steps below show what to fix first.`]
    : b.target ? (a.fits ? [`You can afford ${rm(b.target)}`, 'yes', `${a.tight ? 'It fits today, but a 1 point rise in loan rates would push the instalment over your limit.' : 'It fits your pay and your savings, even if loan rates rise by 1 point.'} Your highest price is about ${rm(m.max)}.`]
      : [`${rm(b.target)} is too much for now`, 'no', `${need[0].toUpperCase() + need.slice(1)}. ${n ? `If you keep saving, it could fit around ${monthOf(addMonths(new Date(), n))}. ` : ''}What you can afford today is about ${rm(m.max)}.`])
    : [`Look at homes up to ${rm(m.max)}`, 'yes', `${m.limit === 'income' ? 'Your monthly pay sets this limit, not your savings.' : 'Your savings set this limit, not your pay.'} It is a ceiling, not a goal. A lower price leaves you more room.`];
  const u = a.u, sell = sharesToSell(a, b), guar = list.some((h) => ['cagamas', 'sjkp'].includes(h.id) && h.status === 'maybe'), shares = [...new Set([...(guar ? [100] : []), 90, 80, 70, a.loanPct])].sort((x, y) => y - x);
  const stamp = list.find((h) => h.id === 'stamp'), gapIf = a.fits && stamp.status === 'maybe' ? stamp.worth - a.left : 0;
  const doable = !a.fits && m.max ? m.max : price, todo = planSteps(b, doable, doable === price ? list : helpFor(doable, b, assess(doable, b).loanPct), new Date(), price);
  const end = b.age ? b.age + b.years : 0;
  view.innerHTML = `<section class="verdict" data-v="${tone}"><h1>${head}</h1><p>${text}</p>${b.target || !m.max ? '' : reach(b)}${m.max ? '<div class="acts"><button class="main" data-afford>Show homes I can afford</button><a class="btn" href="#details">Change my details</a></div>' : '<div class="acts"><a class="btn main" href="#details">Change my details</a></div>'}
  ${gapIf > 0 ? `<p><b>One risk:</b> this counts on the 2027 stamp duty discount. If it turns out not to cover homes bought from an owner, you would be about ${rm(gapIf)} short at ${rm(price)}. A home at RM 500,000 or less does not have this risk.</p>` : ''}
  ${st.budget.moved ? '<p><b>New:</b> the app now keeps an emergency fund aside itself. If you left yours out of your savings before, <a href="#details">add it back</a>, and add your age and pay before deductions.</p>' : ''}
  ${b.spendGuess ? `<p class="soft">We guessed your living costs as half your take-home pay. <a href="#details">Add the real figure</a> for a better answer.</p>` : ''}</section>
  <section><h2>What to do next</h2><p class="soft">${doable === price ? `For a home at ${rm(price)}${b.target || m.max ? '' : ', as an example'}.` : `First how to reach ${rm(price)}, then the steps for a home you can afford today, at ${rm(doable)}.`}</p><ol class="todo">${todo.map((s) => `<li><span>${s.when}</span><b>${s.title}</b><p>${s.text}${s.link ? ` <a href="${s.link[0]}">${s.link[1]}</a>.` : ''}</p></li>`).join('')}</ol></section>
  <section><h2>Government help at ${rm(price)}</h2><p>${worth ? `You should get help worth about <b>${rm(worth)}</b>${maybe ? `, and maybe ${rm(maybe)} more` : ''}.` : maybe ? `You may get help worth about <b>${rm(maybe)}</b>, once one open rule is confirmed.` : 'We found no sure saving yet with these details.'} Tap a line for the rules.</p>
  ${[...list].sort((x, y) => 'yes maybe ask no'.indexOf(x.status) - 'yes maybe ask no'.indexOf(y.status)).map(helpRow).join('')}${capNote(price, b)}<p style="margin-top:14px"><a href="#help">Try another price</a></p></section>
  <section><h2>Your money for a ${rm(price)} home</h2>${table([['Ready cash', rm(b.cash)], ...(b.fd ? [['Fixed deposits', rm(b.fd)]] : []), ...(b.shares ? [[`Shares, counted ${num(st.budget.shareCut)}% lower`, rm(b.sharesNet)]] : []), ['Emergency fund kept aside', `- ${rm(a.keep)}`], ['Can be spent by signing day, if deposits and shares are cashed in', rm(b.early - a.keep), 'sum'], ...(a.epf ? [['EPF, paid after you sign', rm(a.epf)]] : [])])}
  ${b.shares ? `<p style="margin-top:12px">${sell > 0 ? `You would need to sell about ${rm(sell)} of your shares.` : 'You would not need to sell any shares.'}</p>` : ''}
  <h3 style="margin-top:24px">What you pay, and when</h3>${table([['Deposit up to 10%, by signing', rm(u.first)], ['Lawyer’s fees with 8% tax, at most', rm(u.legal)], ['Bank valuation and small fees, a guess', rm(u.small)], ['Needed by signing day', rm(u.signing), 'sum'], ...(u.down > u.first + 1 ? [['Rest of the down payment', rm(u.down - u.first)]] : []), ['Stamp duty, transfer and loan', rm(u.duty.transfer + u.duty.loan)], ['Repairs, furniture, moving', rm(u.extras)], ['Needed before you move in', rm(u.later), 'sum'], ['In all', rm(u.total), 'sum']])}
  <p style="margin-top:12px">${a.fitsCash ? `You would have about <b>${rm(a.left)}</b> left on top of your emergency fund.` : `You would be about <b>${rm(a.short)}</b> short, with your emergency fund kept aside.`}</p></section>
  <section><h2>How much to put down</h2><table class="money"><thead><tr><th>Down</th><th class="num">Cash needed</th><th class="num">A month</th><th class="num">Interest in all</th></tr></thead><tbody>${shares.map((s) => { const x = assessAt(price, b, s), k = (v) => Math.round(v).toLocaleString();
    return `<tr${s === a.loanPct ? ' class="pickrow"' : ''}><td>${100 - s}%<br><small>${x.fits ? 'fits' : x.fitsPay ? 'too much cash' : x.fitsCash ? 'instalment too high' : 'does not fit'}</small></td><td class="num">${k(x.cash)}</td><td class="num">${k(x.monthly)}</td><td class="num">${k(x.monthly * b.years * 12 - x.u.loan)}</td></tr>`; }).join('')}</tbody></table>
  <p style="margin-top:12px">${a.fits ? `We suggest <b>${100 - a.loanPct}% down</b>, the smallest that fits. ` : ''}Cash you put into a home is hard to get back out. A flexible loan lets you pay extra later to cut the interest, so ask the bank for one.${guar ? ' No down payment needs a loan guarantee and the bank’s approval.' : ''}</p></section>
  <section><h2>Every month</h2><p>The instalment is about <b>${rm(a.monthly)}</b> for ${b.years} years at ${b.rate}%. If rates rise by 1 point, it becomes about <b>${rm(a.later)}</b>. Maintenance fees, insurance and assessment tax come on top.</p>${end > 60 ? `<p class="note">The loan would run until you are ${end}. Plan how you will pay after you stop working. A shorter loan or using EPF later to reduce it can help.</p>` : ''}${b.age ? '' : '<p class="soft">Add your age, because it can shorten the loan and raise the instalment.</p>'}</section>
  ${m.max ? raise(b, m) : ''}
  <section><h2>Your details and privacy</h2>${PRIVATE}<p class="soft">This is an estimate, not a loan approval or financial advice. Banks use their own rules. Rates checked on ${RATES.checked}.</p><div class="acts"><button class="danger" id="wipe">Erase my details</button></div></section>`;
  let armed; $('#wipe').addEventListener('click', (e) => { if (!armed) { armed = true; e.target.textContent = 'Tap again to erase'; return; } st.budget = blank().budget; save(); plan(); view.scrollTop = 0; toast('Your details are erased'); });
}

function help(at) {
  const b = myBudget() || { ...budgetNow(), early: 0, income: 0 }, price = at || aimOf(b, myBudget() ? maxPrice(b) : { max: 0 }), pct100 = myBudget() ? assess(price, b).loanPct : 90, list = helpFor(price, b, pct100);
  view.innerHTML = `<section><p><a href="#plan">Back to my plan</a></p><h1>Government help for a first home</h1><p>Most help stops at a price limit. Try a price to see what changes.</p><form id="hf" class="find">${field('hp', 'Home price (RM)', Math.round(price))}<button class="main">Check</button></form></section>
  <section><h2>At ${rm(price)}</h2>${list.map(helpRow).join('')}${capNote(price, b)}</section>
  <section><h2>Help that has ended</h2>${NOT_COUNTED.map(([t, d, [n, u]]) => `<h3>${t}</h3><p>${d} <span class="soft">Source: <a href="${u}" target="_blank" rel="noopener noreferrer">${n}</a>.</span></p>`).join('')}<p class="soft">Rules change with each Budget, usually in October. Everything here was checked on ${CHECKED}. Confirm with the office named before you sign.</p></section>`;
  $('#hf').addEventListener('submit', (e) => { e.preventDefault(); const v = num($('#hp').value); if (v < 10000) return toast('Enter the full price, such as 450000'); go('help-' + Math.round(v)); });
}

/* Guide */
function learn() {
  view.innerHTML = `<section><h1>Buying your first home, step by step</h1><p>Most of it can be done by message and from home.</p><ol class="steps">${STEPS.map(([t, d]) => `<li><b>${t}</b><br>${d}</li>`).join('')}</ol></section>
  <section><h2>What this app cannot do for you</h2><p>It has never seen the home. Before you sign, three things still need real people: one proper viewing, your own lawyer’s title search, and the bank’s valuation. If going out is hard, choose one or two final homes and visit only those.</p></section>
  <section><h2>Words you will meet</h2>${TERMS.map(([t, d]) => `<details><summary>${t}</summary><p>${d}</p></details>`).join('')}</section>
  <section><h2>Where the prices come from</h2><p>Every price is from the <a href="${D.meta.url}" target="_blank" rel="noopener">Open Sales Data</a> of the National Property Information Centre (NAPIC), part of the government’s valuation department. This copy was taken on ${esc(D.meta.retrieved)}.</p>
  <ul><li>It does not hold every sale, and new sales can take months to appear.</li><li>Some low prices may be transfers within a family, not market sales. Middle prices reduce their effect.</li><li>It holds no asking prices. You type those in from a listing.</li><li>NAPIC has not reviewed or approved this app. This is not a valuation or financial advice.</li></ul><p class="soft">App version: ${VERSION}.</p></section>`;
}

async function copy(text, done) { try { await navigator.clipboard.writeText(text); toast(done); } catch { toast('Copying is blocked here. Press and hold the text instead'); } }
view.addEventListener('click', (e) => {
  if (e.target.closest('[data-afford]')) { st.find = { ...blank().find, fit: true }; save(); shown = 30; go('explore'); return; }
  const b = e.target.closest('[data-copy]'); if (b) copy($('#' + b.dataset.copy).textContent, 'Copied');
});

const go = (h) => { if (location.hash === '#' + h) route(); else location.hash = h; };
function route() {
  const h = location.hash.slice(1), [page, ...rest] = h.split('-'), arg = rest.join('-');
  const pages = { explore, scheme: () => scheme(Number(arg)), check, saved, home: () => home(arg), plan, budget: plan, details, help: () => help(Number(arg)), learn };
  const name = pages[page] ? page : 'plan'; chartWatch?.disconnect(); pages[name](); view.scrollTop = 0;
  const tab = { scheme: 'explore', home: 'saved', budget: 'plan', details: 'plan', help: 'plan' }[name] || name;
  document.querySelectorAll('#tabs a').forEach((a) => (a.dataset.tab === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
}

try { navigator.serviceWorker?.register('sw.js').catch(() => {}); } catch { /* not allowed in a preview frame */ }

load().then(() => { addEventListener('hashchange', route); route(); }, () => { view.innerHTML = '<section><h1>The sale records did not load</h1><p>Check your connection, then try again.</p><button class="main" id="again">Try again</button></section>'; $('#again').addEventListener('click', () => location.reload()); });
