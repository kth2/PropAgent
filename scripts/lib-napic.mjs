// Turns NAPIC "Open Sales Data" CSV exports into the compact file the app reads.
export const TYPES = [
  'Condominium/Apartment', 'Flat', 'Low-Cost Flat', 'Town House',
  '1 - 1 1/2 Storey Terraced', '2 - 2 1/2 Storey Terraced', 'Cluster House',
  '1 - 1 1/2 Storey Semi-Detached', '2 - 2 1/2 Storey Semi-Detached', 'Detached', 'Low-Cost House',
];
export const DISTRICTS = ['Timur Laut', 'Barat Daya', 'Seberang Perai Utara', 'Seberang Perai Tengah', 'Seberang Perai Selatan'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// The same scheme is spelled several ways in the source, e.g. "TMN X" and "TAMAN X".
export const cleanScheme = (s) => s.replace(/\s+/g, ' ').trim().toUpperCase().replace(/\bTMN\b\.?/g, 'TAMAN').replace(/\s*\(\s*/g, ' (').replace(/\s*\)/g, ')');

export function toRecords(csvText) {
  const [head, ...rows] = parseCsv(csvText.replace(/^\uFEFF/, ''));
  if (!head) return [];
  const col = (name) => { const i = head.findIndex((h) => h.trim() === name); if (i < 0) throw new Error(`Column missing from NAPIC file: ${name}`); return i; };
  const c = { d: col('District'), a: col('Land/Parcel Area'), f: col('Main Floor Area'), m: col('Mukim'), t: col('Month, Year of Transaction Date'),
    p: col('Property Type'), s: col('Scheme Name/Area'), n: col('Tenure'), rm: col('Transaction Price'), l: col('Unit Level') };
  const num = (v) => { const n = Number(String(v).replace(/,/g, '')); return Number.isFinite(n) && n > 0 ? n : 0; };
  const out = [];
  for (const r of rows) {
    if (r.length !== head.length) continue;
    const [mon, yr] = r[c.t].split(' ');
    const month = MONTHS.indexOf(mon);
    const rec = { district: r[c.d].trim(), mukim: r[c.m].trim(), scheme: cleanScheme(r[c.s]), type: r[c.p].trim(), leasehold: r[c.n].trim() === 'Leasehold',
      ym: Number(yr) * 12 + month, area: num(r[c.a]), floor: num(r[c.f]), price: num(r[c.rm]), level: r[c.l].trim() };
    if (month < 0 || !rec.scheme || !rec.price || !rec.area || !TYPES.includes(rec.type) || !DISTRICTS.includes(rec.district)) continue;
    out.push(rec);
  }
  return out;
}

export function pack(records, retrieved) {
  // Schemes are sorted so the same sales always give the same file, whatever order they arrive in.
  const key = (r) => [DISTRICTS.indexOf(r.district), r.mukim, r.scheme].join('|');
  const keys = [...new Set(records.map(key))].sort();
  const index = new Map(keys.map((k, i) => [k, i]));
  const list = keys.map((k) => { const [d, m, ...n] = k.split('|'); return [Number(d), m, n.join('|')]; });
  const sales = records.map((r) => [index.get(key(r)), r.ym, TYPES.indexOf(r.type), r.leasehold ? 1 : 0, Math.round(r.area * 10) / 10, Math.round(r.floor * 10) / 10, r.price, r.level === '-' ? '' : r.level])
    .sort((a, b) => b[1] - a[1] || a[0] - b[0] || a[6] - b[6] || a[4] - b[4] || a[2] - b[2] || (a[7] < b[7] ? -1 : a[7] > b[7] ? 1 : 0));
  return { meta: { source: 'NAPIC (JPPH) Open Sales Data', url: 'https://napic.jpph.gov.my/en/open-sales-data', retrieved, count: sales.length,
    from: Math.min(...sales.map((s) => s[1])), to: Math.max(...sales.map((s) => s[1])) }, districts: DISTRICTS, types: TYPES, schemes: list, sales };
}

export const serialise = (d) => `{"meta":${JSON.stringify(d.meta)},\n"districts":${JSON.stringify(d.districts)},\n"types":${JSON.stringify(d.types)},\n"schemes":[\n${d.schemes.map((x) => JSON.stringify(x)).join(',\n')}\n],\n"sales":[\n${d.sales.map((x) => JSON.stringify(x)).join(',\n')}\n]}\n`;
