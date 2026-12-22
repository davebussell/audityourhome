/**
 * Reads the usage files utilities let people download: Green Button XML (ESPI) and CSV.
 * Runs in the browser; the file itself never leaves it.
 */
import type { Bill, BillFuel, HourRow } from './energy';
import { fromDay } from './energy';

export interface UsageFile { kind: 'hourly' | 'bills'; fuel: BillFuel; hours: HourRow[]; bills: Bill[]; note?: string; /** times already in local clock time */ local?: boolean }

const text = (el: Element | null | undefined, tag: string) => el?.getElementsByTagNameNS('*', tag)[0]?.textContent?.trim() ?? '';
/** ESPI unit codes → fuel and multiplier to our unit. */
const UOM: Record<string, { fuel: BillFuel; k: number }> = {
  '72': { fuel: 'electricity', k: 0.001 }, // Wh
  '42': { fuel: 'gas', k: 1 }, // m³
  '119': { fuel: 'gas', k: 0.0283168 }, // ft³
  '169': { fuel: 'gas', k: 2.8128 }, // therm = 105.48 MJ, at 37.5 MJ/m³
};

const RAN = 'Download it again as hourly electricity use, or add the bills by hand.';
export function parseGreenButton(xml: string): UsageFile {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('This file isn’t readable as Green Button data.');
  const all = (tag: string) => [...doc.getElementsByTagNameNS('*', tag)];
  const entry = (el: Element) => { let e: Element | null = el; while (e && e.localName !== 'entry') e = e.parentElement; return e; };
  const links = (e: Element | null, rel: string) => (e ? [...e.children].filter((c) => c.localName === 'link' && c.getAttribute('rel') === rel).map((c) => (c.getAttribute('href') ?? '').replace(/\/+$/, '')).filter(Boolean) : []);
  const types = all('ReadingType').map((r) => {
    const e = entry(r);
    return { uom: text(r, 'uom'), mult: Number(text(r, 'powerOfTenMultiplier') || 0), flow: text(r, 'flowDirection'), len: Number(text(r, 'intervalLength') || 0), el: r as Element, self: links(e, 'self')[0] ?? '' };
  });
  type Type = (typeof types)[number];
  const blocks = all('IntervalBlock');
  if (!blocks.length) throw new Error('This file has no usage readings in it.');
  if (!types.length) throw new Error(`This file doesn’t say what its readings measure. ${RAN}`);
  // The standard ties a block to its meter reading by link, and the meter reading to its reading type.
  const meters = all('MeterReading').map((m) => { const e = entry(m), rel = links(e, 'related'); return { self: links(e, 'self')[0] ?? '', rel, type: types.find((t) => t.self && rel.includes(t.self)) ?? null }; });
  const before = (b: Element): Type | null => { let last: Type | null = null; for (const t of types) if (b.compareDocumentPosition(t.el) & Node.DOCUMENT_POSITION_PRECEDING) last = t; return last; };
  // Without links, order can be trusted only when every reading type is followed by blocks of its own.
  const inOrder = types.every((t) => blocks.some((b) => before(b) === t)) && blocks.every((b) => before(b));
  const owner = (b: Element): { type: Type; meter: string; point: string } => {
    const up = links(entry(b), 'up')[0] ?? '', self = links(entry(b), 'self')[0] ?? '';
    const m = up ? meters.find((x) => x.rel.includes(up) || (x.self && up.startsWith(`${x.self}/`))) : undefined;
    const type = m?.type ?? (types.length === 1 ? types[0] : inOrder ? before(b) : null);
    if (!type) throw new Error(`We couldn’t match this file’s readings to what they measure. ${RAN}`);
    const where = m?.self || up || self;
    return { type, meter: where || `t${types.indexOf(type)}`, point: /^(.*\/UsagePoint\/[^/]+)/.exec(where)?.[1] ?? '' };
  };
  // readings by meter and by length: an hourly set and a daily set of the same use must never be added up
  const sets = new Map<string, { type: Type; point: string; len: number; v: Map<number, { len: number; v: number }> }>();
  const size = (s: number) => (s <= 3600 ? s : s >= 82800 && s <= 90000 ? 86400 : s >= 20 * 86400 ? 2592000 : s);
  let skipped = false;
  for (const b of blocks) {
    const o = owner(b), u = UOM[o.type.uom];
    if (!u || o.type.flow === '19') { skipped = true; continue; }
    for (const r of b.getElementsByTagNameNS('*', 'IntervalReading')) {
      const start = Number(text(r, 'start')), len = Number(text(r, 'duration')) || o.type.len, v = Number(text(r, 'value'));
      if (!start || !Number.isFinite(v) || !len) continue;
      const k = `${o.meter}|${types.indexOf(o.type)}|${size(len)}`;
      let x = sets.get(k); if (!x) sets.set(k, (x = { type: o.type, point: o.point, len: size(len), v: new Map() }));
      x.v.set(start, { len, v: v * 10 ** o.type.mult * u.k });
    }
  }
  if (!sets.size) throw new Error(skipped ? `This file holds no electricity or gas use we can read: only power sent to the grid, or a unit we don’t know. ${RAN}` : 'This file has no usage readings in it.');
  const S = [...sets.values()], fuel = S.some((x) => UOM[x.type.uom].fuel === 'electricity') ? 'electricity' as const : 'gas' as const;
  let mine = S.filter((x) => UOM[x.type.uom].fuel === fuel);
  if (mine.some((x) => x.type.flow !== '4')) mine = mine.filter((x) => x.type.flow !== '4'); // net readings only when there is nothing better
  const cover = (n: number) => mine.filter((x) => x.len === n).reduce((a, x) => a + [...x.v.values()].reduce((q, r) => q + r.len, 0), 0);
  const lens = [...new Set(mine.map((x) => x.len))].sort((a, b) => a - b), most = Math.max(...lens.map(cover)), len = lens.find((n) => cover(n) >= most * 0.6)!;
  const map = new Map<number, { len: number; v: number; point: string }>();
  for (const x of mine.filter((q) => q.len === len)) for (const [t, r] of x.v) {
    const was = map.get(t);
    if (!was) map.set(t, { ...r, point: x.point });
    else if (Math.abs(was.v - r.v) < 1e-9 && was.point === x.point && x.point) continue; // the same reading twice
    else if (x.point && was.point && x.point !== was.point) was.v += r.v; // a second meter
    else throw new Error(`This file holds two sets of readings for the same hours, and doesn’t say how they add up. ${RAN}`);
  }
  const out = collect([...map].map(([s, x]) => ({ start: s * 1000, len: x.len * 1000, v: x.v })), fuel);
  if (S.some((x) => UOM[x.type.uom].fuel !== fuel)) out.note = 'This file also holds natural gas readings. We read the electricity; add the gas bills by hand.';
  return out;
}

function collect(rows: { start: number; len: number; v: number }[], fuel: BillFuel, local = false): UsageFile {
  if (!rows.length) throw new Error('This file has no usage readings in it.');
  rows.sort((a, b) => a.start - b.start);
  const DAY = 86400000, len = rows[Math.floor(rows.length / 2)].len;
  if (len > 20 * DAY) {
    return { kind: 'bills', fuel, hours: [], local, bills: rows.map((r) => ({ fuel, start_on: fromDay(r.start), end_on: fromDay(r.start + r.len - DAY), usage: round(r.v) })) };
  }
  const hours = new Map<number, number>();
  if (len <= 3600000) for (const r of rows) { const h = Math.floor(r.start / 3600000) * 3600000; hours.set(h, (hours.get(h) ?? 0) + r.v); }
  return { kind: 'hourly', fuel, local, hours: fuel === 'electricity' ? [...hours].map(([t, kwh]) => ({ t, kwh })) : [], bills: monthly(rows.map((r) => ({ t: r.start, v: r.v })), fuel, local) };
}
const round = (v: number) => Math.round(v * 10) / 10;

/** Whole calendar months from finer readings, so the weather analysis can use them. Months with gaps are left out. */
export function monthly(rows: { t: number; v: number }[], fuel: BillFuel, local = false): Bill[] {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: local ? 'UTC' : 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' });
  const m = new Map<string, { v: number; days: Set<string> }>();
  for (const r of rows) { const d = fmt.format(new Date(r.t)), k = d.slice(0, 7); let x = m.get(k); if (!x) m.set(k, (x = { v: 0, days: new Set() })); x.v += r.v; x.days.add(d); }
  const out: Bill[] = [];
  for (const [k, x] of [...m].sort()) {
    const [y, mo] = k.split('-').map(Number), n = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    if (x.days.size < n - 1) continue;
    out.push({ fuel, start_on: `${k}-01`, end_on: `${k}-${String(n).padStart(2, '0')}`, usage: round(x.v) });
  }
  return out;
}

export function splitCsv(line: string, sep = /[,;\t]/): string[] {
  const out: string[] = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (sep.test(c)) { out.push(cur.trim()); cur = ''; } else cur += c;
  }
  out.push(cur.trim());
  return out;
}
const MON: [RegExp, number][] = [[/^jan/, 1], [/^f[eé]v|^feb/, 2], [/^mar/, 3], [/^avr|^apr/, 4], [/^mai|^may/, 5], [/^juin|^jun/, 6], [/^juil|^jul/, 7], [/^ao[uû]|^aug/, 8], [/^sep/, 9], [/^oct/, 10], [/^nov/, 11], [/^d[eé]c/, 12]];
const monthNo = (w: string) => MON.find(([re]) => re.test(w.toLowerCase()))?.[1] ?? 0;
const TIME = /^[T ,]*(\d{1,2})(?:[:h](\d{2}))?(?::\d{2})?(?:\.\d+)?\s*([AaPp]\.?[Mm]\.?)?/;
/** Date-time as UTC milliseconds of the local clock. Year first, month names, or slashes once the file has settled which comes first. */
function when(s: string, dayFirst: boolean | null): number | null {
  let y = 0, mo = 0, d = 1, rest = '', m: RegExpExecArray | null;
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(.*)$/.exec(s))) { y = +m[1]; mo = +m[2]; d = +m[3]; rest = m[4]; }
  else if ((m = /^(\d{4})(\d{2})(\d{2})(?!\d)(.*)$/.exec(s))) { y = +m[1]; mo = +m[2]; d = +m[3]; rest = m[4]; }
  else if ((m = /^(\d{4})[-/.](\d{1,2})$/.exec(s))) { y = +m[1]; mo = +m[2]; }
  else if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(.*)$/.exec(s))) { if (dayFirst === null) return null; y = +m[3]; mo = dayFirst ? +m[2] : +m[1]; d = dayFirst ? +m[1] : +m[2]; rest = m[4]; }
  else if ((m = /^([a-zà-ÿ]{3,})\.?[ -]+(\d{1,2})(?:st|nd|rd|th)?,?[ -]+(\d{4})(.*)$/i.exec(s))) { mo = monthNo(m[1]); d = +m[2]; y = +m[3]; rest = m[4]; }
  else if ((m = /^(\d{1,2})[ -]+([a-zà-ÿ]{3,})\.?,?[ -]+(\d{4})(.*)$/i.exec(s))) { d = +m[1]; mo = monthNo(m[2]); y = +m[3]; rest = m[4]; }
  else if ((m = /^([a-zà-ÿ]{3,})\.?,?[ -]+(\d{4})$/i.exec(s))) { mo = monthNo(m[1]); y = +m[2]; }
  else return null;
  const c = TIME.exec(rest);
  let hr = c ? +c[1] : 0;
  if (c?.[3]) hr = (hr % 12) + (/p/i.test(c[3]) ? 12 : 0);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || hr > 24) return null;
  return Date.UTC(y, mo - 1, d, hr, c?.[2] ? +c[2] : 0);
}

/** Units a column can be in. Anything else is refused: a guess here would put a wrong number in someone's file. */
const UNITS: { re: RegExp; fuel: BillFuel | null; k: number }[] = [
  { re: /kwh|kilowatt-?\s?(hour|heure)/i, fuel: 'electricity', k: 1 },
  { re: /\bm3\b|m³|cubic met|mètres? cubes?/i, fuel: 'gas', k: 1 },
  { re: /\bgj\b|gigajoule/i, fuel: 'gas', k: 1 / 0.0375 },
  { re: /\btherms?\b/i, fuel: 'gas', k: 2.8128 },
  { re: /lit(re|er)s?\b|\(l\)/i, fuel: null, k: 1 },
];
const HAND = 'Add the bills by hand instead.';

export function parseCsv(csv: string): UsageFile {
  const lines = csv.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  const headLike = (r: string[]) => r.length > 1 && r.some((c) => /date|time|start|period|month|mois|heure/i.test(c)) && r.some((c) => /kwh|m3|m³|\bgj\b|therm|usage|consumption|consommation|cubic|litre|quantity/i.test(c));
  const at = lines.findIndex((l) => headLike(splitCsv(l)));
  if (at < 0) throw new Error(`We couldn’t find a date column and a usage column in this file. ${HAND}`);
  const sep = [';', '\t', ','].map((c) => ({ c, n: splitCsv(lines[at], new RegExp(c === '\t' ? '\t' : c)).length })).sort((a, b) => b.n - a.n)[0].c;
  const re = new RegExp(sep === '\t' ? '\t' : sep), rows = lines.slice(at).map((l) => splitCsv(l, re)), H = rows[0], body = rows.slice(1).filter((r) => r.length > 1), top = lines.slice(0, at).join(' ');
  const cols = (yes: RegExp, no?: RegExp) => H.map((c, i) => (yes.test(c) && !no?.test(c) ? i : -1)).filter((i) => i >= 0);
  const NOT_USE = /cost|\$|price|prix|coût|montant|amount|charge|date|type|unit|start|end|period/i;

  // dates: the column that holds dates, a period's start before anything else
  const dated = (i: number) => body.slice(0, 5).some((r) => /\d{4}[-/.]\d|^\d{8}|\d[-/.]\d{1,2}[-/.]\d{4}|[a-zà-ÿ]{3,}\.?[ ,-]+(\d{1,2}[a-z]*,?[ -]+)?\d{4}/i.test(r[i] ?? ''));
  const END = /\bend|\bto\b|until|\bfin\b/i, READ = /bill|invoice|statement|factur|relev|read/i;
  const start = [...cols(/start|from|début|debut/i, END), ...cols(/interval|period|période/i, END), ...cols(/date|time|month|mois|heure/i, END)].find(dated) ?? -1;
  const end = cols(END).find(dated) ?? -1, hourCol = H.findIndex((c, i) => i !== start && /^(hour|time|start time|heure)$/i.test(c));

  // use: one column, or on-peak, mid-peak and off-peak columns that add up
  const unitCols = cols(UNITS.reduce((a, u) => new RegExp(`${a.source}|${u.re.source}`, 'i'), /kwh/i), /cost|\$|price|prix|coût|export|generat|received|unit|reading|relev|lecture|index/i), wordCols = cols(/usage|consumption|consommation|quantity/i, NOT_USE);
  let use = unitCols.length ? unitCols : wordCols.slice(0, 1);
  if (use.length > 1) { const total = use.filter((i) => /total/i.test(H[i])), parts = use.filter((i) => /peak|\bon\b|\boff\b|\bmid\b|overnight|tier|pointe|tranche/i.test(H[i])); use = total.length === 1 ? total : parts.length === use.length ? parts : []; if (!use.length) throw new Error(`This file has several usage columns and we can’t tell which is the total. ${HAND}`); }
  if (start < 0 || !use.length) throw new Error(`We couldn’t find a date column and a usage column in this file. ${HAND}`);
  const unitCol = H.findIndex((c) => /^(unit|units|uom|unité|unités|unit of measure)$/i.test(c));
  const saidIn = (t: string) => UNITS.filter((u) => u.re.test(t));
  const unit = [use.map((i) => H[i]).join(' '), unitCol >= 0 ? [...new Set(body.map((r) => r[unitCol]))].join(' ') : '', H.join(' '), top].map(saidIn).find((x) => x.length);
  if (!unit || unit.length > 1) throw new Error(`We couldn’t tell what unit this file’s use is in. ${HAND}`);
  const all = `${H.join(' ')} ${top}`, fuel: BillFuel | null = unit[0].fuel ?? (/propane/i.test(all) ? 'propane' : /oil|mazout/i.test(all) ? 'oil' : null);
  if (!fuel) throw new Error(`We couldn’t tell whether this is heating oil or propane. ${HAND}`);
  const costCols = cols(/cost|amount|charge|\$|coût|montant/i, /kwh|m3|m³/i), cost = costCols.find((i) => /total/i.test(H[i])) ?? (costCols.length === 1 ? costCols[0] : -1);

  const slash = body.map((r) => /^(\d{1,2})[-/.](\d{1,2})[-/.]\d{4}/.exec(r[start] ?? '')).filter(Boolean) as RegExpExecArray[];
  const dayFirst = !slash.length ? false : slash.some((m) => +m[1] > 12) ? true : slash.some((m) => +m[2] > 12) ? false : null;
  if (dayFirst === null) throw new Error('The dates in this file could be read two ways (day first or month first). Add the bills by hand, or download the Green Button XML file.');
  // "2,85" is a decimal in a semicolon or tab file and "1,234" a thousand in a comma file
  const euro = sep !== ',' && body.some((r) => use.some((i) => /^-?[\d\s\u00a0\u202f]*\d,\d+$/.test(r[i] ?? ''))) && !body.some((r) => use.some((i) => /\d\.\d/.test(r[i] ?? '')));
  const num = (v?: string) => { let q = String(v ?? '').replace(/[\s\u00a0\u202f$]/g, ''); q = euro || /^-?\d+,\d{1,2}$/.test(q) ? q.replace(',', '.') : q.replace(/,(?=\d{3})/g, ''); return /^-?\d*\.?\d+/.test(q) ? parseFloat(q) : null; };
  // rows with the same start (one per price period, or the repeated hour in November) are parts of one reading
  const pt = new Map<number, { t: number; e: number | null; v: number; c: number | null }>();
  const seen = new Set<string>(); let negative = false;
  for (const r of body) {
    const raw = r.join('|'); if (seen.has(raw)) continue; seen.add(raw); // two exports pasted together
    const joined = hourCol >= 0 && !/\d[:h]\d\d/.test(r[start] ?? '') ? `${r[start]} ${/^\d{1,2}$/.test(r[hourCol] ?? '') ? `${r[hourCol]}:00` : r[hourCol] ?? ''}` : r[start] ?? '';
    const t = when(joined.trim(), dayFirst), vs = use.map((i) => num(r[i]));
    if (t === null || vs.every((v) => v === null) || vs.some((v) => v !== null && v < 0)) { negative ||= vs.some((v) => v !== null && v < 0); continue; }
    const v = vs.reduce<number>((a, q) => a + (q ?? 0), 0) * unit[0].k, c = cost >= 0 ? num(r[cost]) : null, was = pt.get(t);
    if (was) { was.v += v; if (c !== null) was.c = (was.c ?? 0) + c; } else pt.set(t, { t, e: end >= 0 ? when(r[end] ?? '', dayFirst) : null, v, c });
  }
  const pts = [...pt.values()].sort((a, b) => a.t - b.t);
  if (pts.length < 2) throw new Error('This file has too few readings to use.');
  const gaps = pts.slice(1).map((p, i) => p.t - pts[i].t).sort((a, b) => a - b), step = gaps[Math.floor(gaps.length / 2)];
  const DAY = 86400000, note = negative ? 'We left out rows where you sent more power to the grid than you used.' : undefined;
  if (step > 20 * DAY) {
    const firsts = pts.every((p) => new Date(p.t).getUTCDate() === 1);
    // one date a bill, and not the first of the month: that is the reading or billing date, which closes the period
    if (end < 0 && !firsts && (READ.test(H[start]) || !/start|from|début|debut/i.test(H[start]))) return { kind: 'bills', fuel, note, hours: [], bills: pts.slice(1).map((p, i) => ({ fuel, start_on: fromDay(pts[i].t + DAY), end_on: fromDay(p.t), usage: round(p.v), cost: p.c })) };
    const monthEnd = (t: number) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0); };
    const bills = pts.map((p, i) => ({ fuel, start_on: fromDay(p.t), end_on: fromDay(p.e !== null && p.e > p.t ? p.e : firsts ? monthEnd(p.t) : (pts[i + 1]?.t ?? p.t + step) - DAY), usage: round(p.v), cost: p.c }));
    // bill files often end one period on the day the next begins: count that day once
    bills.forEach((b, i) => { const n = bills[i + 1]; if (n && b.end_on >= n.start_on) b.end_on = fromDay(Date.parse(`${n.start_on}T00:00:00Z`) - DAY); });
    return { kind: 'bills', fuel, note, hours: [], bills };
  }
  return { ...collect(pts.map((p) => ({ start: p.t, len: Math.min(step, DAY), v: p.v })), fuel, true), note };
}

export function parseUsageFile(content: string): UsageFile {
  return /^\s*(<\?xml|<feed|<[a-z0-9]+:feed|<entry)/i.test(content.replace(/^\uFEFF/, '')) ? parseGreenButton(content) : parseCsv(content);
}
