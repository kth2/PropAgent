// Refreshes app/data/penang.json from the government's public dashboard.
//   node scripts/update-data.mjs            download, then write
//   node scripts/update-data.mjs --check    download and compare, write nothing
//   node scripts/update-data.mjs a.csv ...  build from CSV files already on disk
import { readFile, writeFile } from 'node:fs/promises';
import { toRecords, pack, serialise, DISTRICTS } from './lib-napic.mjs';

const OUT = new URL('../app/data/penang.json', import.meta.url);
const BASE = 'https://public.tableau.com/views/NewPublishOpenDataMei2024/Dashboard1.csv';
const args = process.argv.slice(2), check = args.includes('--check'), files = args.filter((a) => !a.startsWith('--'));

async function download(district) {
  const url = `${BASE}?:showVizHome=no&State=Pulau%20Pinang&District=${encodeURIComponent(district)}`;
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(180000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (e) { if (i === 4) throw new Error(`${district}: ${e.message}`); await new Promise((s) => setTimeout(s, 5000 * 2 ** i)); }
  }
}

const texts = [];
if (files.length) for (const f of files) texts.push(await readFile(f, 'utf8'));
else for (const d of DISTRICTS) { texts.push(await download(d)); console.log('downloaded', d); }

const records = texts.flatMap(toRecords);
const next = pack(records, new Date().toISOString().slice(0, 10));
const old = JSON.parse(await readFile(OUT, 'utf8').catch(() => 'null'));
console.log(`records: ${next.meta.count}${old ? ` (was ${old.meta.count})` : ''}`);
for (const d of DISTRICTS) if (!records.some((r) => r.district === d)) throw new Error(`No records for ${d}; keeping the old file`);
// A sudden drop means the source changed or a download was cut short. Keep the good file.
if (old && next.meta.count < old.meta.count * 0.9) throw new Error('Far fewer records than before; keeping the old file');
if (check) console.log('check only, nothing written');
else if (old && JSON.stringify(old.sales) === JSON.stringify(next.sales)) console.log('no new sales');
else { await writeFile(OUT, serialise(next)); console.log('written'); }
