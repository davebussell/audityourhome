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

export function parseGreenButton(xml: string): UsageFile {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('This file isn’t readable as Green Button data.');
  const types = [...doc.getElementsByTagNameNS('*', 'ReadingType')].map((r) => ({
    uom: text(r, 'uom'), mult: Number(text(r, 'powerOfTenMultiplier') || 0), flow: text(r, 'flowDirection'), len: Number(text(r, 'intervalLength') || 0), entry: r.closest('entry') ?? r.parentElement?.parentElement ?? null,
  }));
  const blocks = [...doc.getElementsByTagNameNS('*', 'IntervalBlock')];
  if (!blocks.length) throw new Error('This file has no usage readings in it.');
  // each meter reading lists its reading type, then its blocks; with one type (the usual file) every block uses it
  const usable = types.filter((t) => UOM[t.uom] && t.flow !== '19');
  const pick = usable[0] ?? { uom: '72', mult: 0, flow: '', len: 0, entry: null };
  const typeOf = (b: Element) => {
    if (usable.length < 2 && types.length < 2) return pick;
    let last: (typeof types)[number] | null = null;
    for (const t of types) if (t.entry && b.compareDocumentPosition(t.entry) & Node.DOCUMENT_POSITION_PRECEDING) last = t;
    return last ?? pick;
  };
  const u = UOM[pick.uom] ?? UOM['72'];
  const map = new Map<number, { len: number; v: number }>();
  for (const b of blocks) {
    const t = typeOf(b);
    if (t.uom !== pick.uom || t.flow === '19') continue;
    for (const r of b.getElementsByTagNameNS('*', 'IntervalReading')) {
      const start = Number(text(r, 'start')), len = Number(text(r, 'duration')) || t.len, v = Number(text(r, 'value'));
      if (!start || !Number.isFinite(v) || !len) continue;
      map.set(start, { len, v: v * 10 ** t.mult * u.k });
    }
  }
  return collect([...map].map(([s, x]) => ({ start: s * 1000, len: x.len * 1000, v: x.v })), u.fuel);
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

export function splitCsv(line: string): string[] {
  const out: string[] = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === ',' || c === ';' || c === '\t') { out.push(cur.trim()); cur = ''; } else cur += c;
  }
  out.push(cur.trim());
  return out;
}
/** Date-time as UTC milliseconds of the local clock. Year-first dates, or month names; a bare 03/04/2026 is refused as ambiguous unless the file settles it. */
function when(s: string, dayFirst: boolean | null): number | null {
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ]+(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*([AaPp][Mm])?)?/.exec(s);
  let y: number, mo: number, d: number;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; } else {
    m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[T ]+(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*([AaPp][Mm])?)?/.exec(s);
    if (!m || dayFirst === null) return null;
    y = +m[3]; mo = dayFirst ? +m[2] : +m[1]; d = dayFirst ? +m[1] : +m[2];
  }
  let h = m[4] ? +m[4] : 0;
  if (m[6]) h = (h % 12) + (/p/i.test(m[6]) ? 12 : 0);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return Date.UTC(y, mo - 1, d, h, m[5] ? +m[5] : 0);
}

export function parseCsv(csv: string): UsageFile {
  const lines = csv.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  const rows = lines.map(splitCsv);
  const hi = rows.findIndex((r) => r.length > 1 && r.some((c) => /date|time|start|period|month/i.test(c)) && r.some((c) => /kwh|m3|m³|usage|consumption|consommation|cubic|litre/i.test(c)));
  if (hi < 0) throw new Error('We couldn’t find a date column and a usage column in this file. Add the bills by hand instead.');
  const H = rows[hi], body = rows.slice(hi + 1);
  const find = (re: RegExp, not?: RegExp) => H.findIndex((c) => re.test(c) && !(not && not.test(c)));
  const start = find(/start|from|interval|date|time|period|month/i, /end|to$|cost|amount/i), end = find(/\bend|\bto\b|until/i);
  const use = find(/kwh|m3|m³|cubic/i, /cost|\$|price/i) >= 0 ? find(/kwh|m3|m³|cubic/i, /cost|\$|price/i) : find(/usage|consumption|consommation|litre/i, /cost|\$|price|date|type/i);
  const cost = find(/cost|amount|charge|\$/i), hourCol = find(/^(hour|time|start time|heure)$/i);
  if (start < 0 || use < 0) throw new Error('We couldn’t find a date column and a usage column in this file. Add the bills by hand instead.');
  const fuel: BillFuel = /m3|m³|cubic|gas/i.test(H.join(' ')) && !/kwh/i.test(H.join(' ')) ? 'gas' : 'electricity';
  const slash = body.map((r) => /^(\d{1,2})[-/](\d{1,2})[-/]\d{4}/.exec(r[start] ?? '')).filter(Boolean) as RegExpExecArray[];
  const dayFirst = !slash.length ? false : slash.some((m) => +m[1] > 12) ? true : slash.some((m) => +m[2] > 12) ? false : null;
  if (dayFirst === null) throw new Error('The dates in this file could be read two ways (day first or month first). Add the bills by hand, or download the Green Button XML file.');
  const num = (s?: string) => { const n = parseFloat(String(s ?? '').replace(/[^0-9.-]/g, '')); return Number.isFinite(n) ? n : null; };
  const pts: { t: number; e: number | null; v: number; c: number | null }[] = [];
  for (const r of body) {
    const joined = hourCol >= 0 && hourCol !== start && !/\d:\d\d/.test(r[start] ?? '') ? `${r[start]} ${/^\d{1,2}$/.test(r[hourCol] ?? '') ? `${r[hourCol]}:00` : r[hourCol] ?? ''}` : r[start] ?? '';
    const t = when(joined, dayFirst), v = num(r[use]);
    if (t === null || v === null || v < 0) continue;
    pts.push({ t, e: end >= 0 ? when(r[end] ?? '', dayFirst) : null, v, c: cost >= 0 ? num(r[cost]) : null });
  }
  if (pts.length < 2) throw new Error('This file has too few readings to use.');
  pts.sort((a, b) => a.t - b.t);
  const gaps = pts.slice(1).map((p, i) => p.t - pts[i].t).sort((a, b) => a - b), step = gaps[Math.floor(gaps.length / 2)];
  const DAY = 86400000;
  if (step > 20 * DAY) {
    const bills = pts.map((p, i) => ({ fuel, start_on: fromDay(p.t), end_on: fromDay(p.e !== null && p.e > p.t ? p.e : (pts[i + 1]?.t ?? p.t + step) - DAY), usage: round(p.v), cost: p.c }));
    // bill files often end one period on the day the next begins: count that day once
    bills.forEach((b, i) => { const n = bills[i + 1]; if (n && b.end_on >= n.start_on) b.end_on = fromDay(Date.parse(`${n.start_on}T00:00:00Z`) - DAY); });
    return { kind: 'bills', fuel, hours: [], bills };
  }
  return collect(pts.map((p) => ({ start: p.t, len: Math.min(step, DAY), v: p.v })), fuel, true);
}

export function parseUsageFile(content: string): UsageFile {
  return /^\s*(<\?xml|<feed|<[a-z0-9]+:feed|<entry)/i.test(content.replace(/^\uFEFF/, '')) ? parseGreenButton(content) : parseCsv(content);
}
