/**
 * My Home energy analysis. Pure functions, no DOM and no network, so every rule here is tested in
 * energy.test.ts. Runs in the visitor's browser on the bills they entered.
 *
 * Bills method: weighted degree-day regression on whole billing periods, after CalTRACK's billing
 * method (https://caltrack-technical-documentation.readthedocs.io/en/latest/methods.html): days-weighted least squares, balance
 * points searched on a grid, positive coefficients only, the model with the highest adjusted R² kept,
 * no cooling term for fuels other than electricity.
 */
import model from '../../data/calc/model.json';

export type BillFuel = 'electricity' | 'gas' | 'oil' | 'propane';
export interface Bill { fuel: BillFuel; start_on: string; end_on: string; usage: number; cost?: number | null }
export type Daily = Map<string, number>;

export const BILL_FUELS: { value: BillFuel; label: string; unit: string; gj: number }[] = [
  { value: 'electricity', label: 'Electricity', unit: 'kWh', gj: model.energyContentGJ.electricity },
  { value: 'gas', label: 'Natural gas', unit: 'm³', gj: model.energyContentGJ.gas },
  { value: 'oil', label: 'Heating oil', unit: 'L', gj: model.energyContentGJ.oil },
  { value: 'propane', label: 'Propane', unit: 'L', gj: model.energyContentGJ.propane },
];
export const fuelInfo = (f: string) => BILL_FUELS.find((x) => x.value === f) ?? BILL_FUELS[0];

const DAY = 86400000;
export const toDay = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
export const fromDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
/** Days in a bill: the end date is the last day counted. */
export const billDays = (b: { start_on: string; end_on: string }) => Math.round((toDay(b.end_on) - toDay(b.start_on)) / DAY) + 1;

interface Period { days: number; use: number; hdd: number[]; cdd: number[]; start: number; end: number; covered: number }
const HB = Array.from({ length: 15 }, (_, i) => 6 + i); // heating balance points 6..20 °C
const CB = [16, 18, 20, 22];

/** Bills with the degree-days of their own dates. A bill whose weather is under 90% known is left out. */
export function periods(bills: Bill[], daily: Daily): Period[] {
  const out: Period[] = [];
  for (const b of [...bills].sort((a, c) => a.start_on.localeCompare(c.start_on))) {
    const s = toDay(b.start_on), e = toDay(b.end_on), days = billDays(b);
    if (!(days >= 10 && days <= 100) || !(b.usage >= 0)) continue;
    const hdd = HB.map(() => 0), cdd = CB.map(() => 0);
    let n = 0;
    for (let t = s; t <= e; t += DAY) {
      const T = daily.get(fromDay(t));
      if (T === undefined) continue;
      n++;
      HB.forEach((x, i) => { hdd[i] += Math.max(0, x - T); });
      CB.forEach((x, i) => { cdd[i] += Math.max(0, T - x); });
    }
    if (n / days < 0.9) continue;
    out.push({ days, use: b.usage, hdd: hdd.map((v) => v / n), cdd: cdd.map((v) => v / n), start: s, end: e, covered: n / days });
  }
  return out;
}

/** Weighted least squares for y = Xb (small systems, Gaussian elimination). */
function wls(X: number[][], y: number[], w: number[]): number[] | null {
  const k = X[0].length;
  const A = Array.from({ length: k }, () => new Array(k + 1).fill(0));
  X.forEach((r, i) => { for (let a = 0; a < k; a++) { for (let b = 0; b < k; b++) A[a][b] += w[i] * r[a] * r[b]; A[a][k] += w[i] * r[a] * y[i]; } });
  for (let c = 0; c < k; c++) {
    let p = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-9) return null;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < k; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let j = c; j <= k; j++) A[r][j] -= f * A[c][j]; }
  }
  return A.map((r, i) => r[k] / r[i]);
}

export interface Fit {
  fuel: BillFuel;
  /** units a day whatever the weather */
  base: number;
  /** units a day for each °C below hb / above cb */
  heat: number; hb: number | null;
  cool: number; cb: number | null;
  r2: number;
  /** typical miss on one bill, as a share of the average bill */
  cv: number;
  /** average units a day over the bills, and how many numbers the model fitted */
  mean: number; k: number;
  bills: number; days: number; from: string; to: string;
  /** good: a year or more of bills and a close fit; early: usable, not settled */
  quality: 'good' | 'early';
}

/** Fits the best weather model, or null when the bills can't support one. */
export function fitBills(fuel: BillFuel, bills: Bill[], daily: Daily): Fit | null {
  const P = periods(bills.filter((b) => b.fuel === fuel), daily);
  const days = P.reduce((s, p) => s + p.days, 0);
  if (P.length < 5 || days < 150) return null;
  const y = P.map((p) => p.use / p.days), w = P.map((p) => p.days);
  const W = w.reduce((a, b) => a + b, 0), mean = y.reduce((s, v, i) => s + v * w[i], 0) / W;
  const sst = y.reduce((s, v, i) => s + w[i] * (v - mean) ** 2, 0);
  let best: { b: number; h: number; hb: number | null; c: number; cb: number | null; adj: number; r2: number; sse: number; k: number } | null = null;
  const consider = (X: number[][], hb: number | null, cb: number | null) => {
    const k = X[0].length;
    if (P.length < k + 2) return;
    const co = wls(X, y, w);
    if (!co || co.some((v) => !Number.isFinite(v)) || co[0] < 0 || co.slice(1).some((v) => v <= 0)) return;
    const sse = y.reduce((s, v, i) => s + w[i] * (v - X[i].reduce((t, x, j) => t + x * co[j], 0)) ** 2, 0);
    const r2 = sst > 0 ? 1 - sse / sst : 0;
    const adj = 1 - (1 - r2) * (P.length - 1) / (P.length - k);
    if (!best || adj > best.adj + 1e-9) best = { b: co[0], h: hb === null ? 0 : co[1], hb, c: cb === null ? 0 : co[co.length - 1], cb, adj, r2, sse, k };
  };
  const enough = (v: number[]) => v.reduce((s, x, i) => s + x * w[i], 0) >= 60;
  HB.forEach((hb, i) => {
    const H = P.map((p) => p.hdd[i]);
    if (!enough(H)) return;
    consider(H.map((x) => [1, x]), hb, null);
    if (fuel === 'electricity') CB.forEach((cb, j) => { const C = P.map((p) => p.cdd[j]); if (cb >= hb && enough(C)) consider(H.map((x, n) => [1, x, C[n]]), hb, cb); });
  });
  if (fuel === 'electricity') CB.forEach((cb, j) => { const C = P.map((p) => p.cdd[j]); if (enough(C)) consider(C.map((x) => [1, x]), null, cb); });
  const f = best as null | { b: number; h: number; hb: number | null; c: number; cb: number | null; r2: number; sse: number; k: number };
  const meta = { fuel, mean, bills: P.length, days, from: fromDay(P[0].start), to: fromDay(P[P.length - 1].end) };
  const year = days >= 330 && (P[P.length - 1].end - P[0].start) / DAY >= 330;
  if (!f || f.r2 < 0.3) {
    const cv = mean > 0 ? Math.sqrt((sst / W) * (P.length / (P.length - 1))) / mean : 0;
    return { ...meta, base: mean, heat: 0, hb: null, cool: 0, cb: null, r2: 0, cv, k: 1, quality: year ? 'good' : 'early' };
  }
  const cv = mean > 0 ? Math.sqrt((f.sse / W) * (P.length / (P.length - f.k))) / mean : 0;
  return { ...meta, base: f.b, heat: f.h, hb: f.hb, cool: f.c, cb: f.cb, r2: f.r2, cv, k: f.k + (f.k > 1 ? 1 : 0), quality: year && f.r2 >= 0.75 && cv <= 0.25 ? 'good' : 'early' };
}

const dayUse = (f: Fit, T: number) => ({ heat: f.hb === null ? 0 : f.heat * Math.max(0, f.hb - T), cool: f.cb === null ? 0 : f.cool * Math.max(0, T - f.cb) });

export interface Year { base: number; heat: number; cool: number; total: number; years: number }
/** A year of use in average weather: the fit run over every full year of daily temperatures held. */
export function typicalYear(f: Fit, daily: Daily): Year | null {
  const keys = [...daily.keys()].sort();
  if (keys.length < 350) return null;
  const end = toDay(keys[keys.length - 1]);
  const span = Math.floor((end - toDay(keys[0]) + DAY) / (365.25 * DAY) + 0.01);
  const years = Math.max(1, span);
  const start = end - Math.round(years * 365.25) * DAY + DAY;
  let n = 0, heat = 0, cool = 0;
  for (const k of keys) { if (toDay(k) < start) continue; const u = dayUse(f, daily.get(k)!); heat += u.heat; cool += u.cool; n++; }
  const s = 365.25 / n, base = f.base * 365.25;
  return { base, heat: heat * s, cool: cool * s, total: base + (heat + cool) * s, years };
}

/** Which systems a heating answer in the home profile stands for: seasonal efficiency used to turn fuel into heat. */
export const HEAT_EFF: Record<string, { fuel: BillFuel; eff: number | null; old?: number }> = {
  gas: { fuel: 'gas', eff: 0.95, old: 0.8 },
  gasboiler: { fuel: 'gas', eff: 0.89, old: 0.82 },
  electric: { fuel: 'electricity', eff: 1 },
  elecfurnace: { fuel: 'electricity', eff: 1 },
  heatpump: { fuel: 'electricity', eff: null },
  geothermal: { fuel: 'electricity', eff: null },
  oil: { fuel: 'oil', eff: 0.85, old: 0.78 },
  propane: { fuel: 'propane', eff: 0.93, old: 0.82 },
};

export interface HeatLoss { wPerC: number; designW: number; designT: number; btuh: number; eff: number }
/**
 * Heat loss measured from the bills: the heating slope in W per °C, then at the design temperature, counted
 * from the balance point the bills show (below it the furnace starts to work). Null for heat pumps (their efficiency moves with
 * the weather) and for homes that also heat with wood or another fuel we can't see. This is what the furnace really
 * averages on such a day: a CSA F280 design load comes out higher, because it leaves out sun, people and appliances.
 */
export function heatLoss(f: Fit, heating: string | null | undefined, age: string | null | undefined, designT: number, secondary: string[] = []): HeatLoss | null {
  const h = HEAT_EFF[heating ?? ''];
  if (!h || h.eff === null || h.fuel !== f.fuel || !(f.heat > 0) || f.r2 < 0.75 || secondary.includes('woodstove')) return null;
  const eff = age === 'old' && h.old ? h.old : h.eff;
  const wPerC = (f.heat * fuelInfo(f.fuel).gj * 1e9 * eff) / 86400;
  const designW = wPerC * ((f.hb ?? 18) - designT);
  const btuh = designW * 3.412;
  return { wPerC, designW, designT, btuh, eff };
}

/** Heat delivered in an average year per m² of floor, in kWh: the measure NRCan's evaluations can be read against. */
export const heatPerM2 = (l: HeatLoss, y: Year, fuel: BillFuel, areaM2: number) => (y.heat * fuelInfo(fuel).gj * l.eff * 277.8) / areaM2;

export interface Verified {
  /** units used against what the "before" pattern would have used in the same weather */
  expected: number; actual: number; saved: number; pct: number; days: number; bills: number;
  /** a year's saving in average weather; null until the bills after the work cover a full year, because a winter's saving isn't a year's */
  perYear: number | null;
  /** half-width of the uncertainty, as a percentage of expected */
  plusMinus: number; clear: boolean;
}
/** Two-sided 95% Student's t. */
const T95 = [12.71, 4.3, 3.18, 2.78, 2.57, 2.45, 2.36, 2.31, 2.26, 2.23, 2.2, 2.18, 2.16, 2.14, 2.13, 2.12, 2.11, 2.1, 2.09, 2.09];
const t95 = (df: number) => T95[Math.max(1, Math.round(df)) - 1] ?? 2;
/** Three bills and 80 days at least: one or two are too easily thrown off by an estimated reading. */
const MIN_AFTER = { bills: 3, days: 80 };

/**
 * Did it work? Compares bills after the work with what the pattern before it predicts for the same weather.
 * `since` and `until` bound the bills used when other work was done close by.
 */
export function verify(fuel: BillFuel, bills: Bill[], daily: Daily, doneOn: string, o: { lastOn?: string; since?: string; until?: string } = {}): Verified | null {
  const last = o.lastOn ?? doneOn, mine = bills.filter((b) => b.fuel === fuel && (!o.since || b.start_on > o.since) && (!o.until || b.end_on < o.until));
  const before = mine.filter((b) => b.end_on < doneOn), after = mine.filter((b) => b.start_on > last);
  const f = fitBills(fuel, before, daily);
  if (!f || f.days < 270) return null;
  const P = periods(after, daily);
  const days = P.reduce((s, p) => s + p.days, 0);
  if (P.length < MIN_AFTER.bills || days < MIN_AFTER.days) return null;
  let expected = 0, actual = 0;
  for (const p of P) {
    const i = f.hb === null ? -1 : HB.indexOf(f.hb), j = f.cb === null ? -1 : CB.indexOf(f.cb);
    expected += p.days * (f.base + (i >= 0 ? f.heat * p.hdd[i] : 0) + (j >= 0 ? f.cool * p.cdd[j] : 0));
    actual += p.use;
  }
  if (!(expected > 0)) return null;
  const saved = expected - actual, pct = (saved / expected) * 100;
  // After ASHRAE Guideline 14's savings uncertainty: 1.26 x t x CV x sqrt((1 + 2/n) / m), 95%, never under 5%.
  // The miss on a bill is a number of units, so it weighs more against a small summer bill: scale it up there, and never down.
  const scale = Math.max(1, (f.mean * days) / expected);
  const plusMinus = Math.max(5, 1.26 * t95(f.bills - f.k) * f.cv * 100 * scale * Math.sqrt((1 + 2 / f.bills) / P.length));
  const span = (P[P.length - 1].end - P[0].start) / DAY, y = days >= 330 && span >= 330 ? typicalYear(f, daily) : null;
  return { expected, actual, saved, pct, days, bills: P.length, perYear: y ? (y.total * pct) / 100 : null, plusMinus, clear: Math.abs(pct) > plusMinus };
}

/** Work that changes how much heat the house needs, against work that changes the machine (and so maybe the fuel). */
const SHELL = ['air-sealing', 'attic-insulation', 'wall-insulation', 'basement-insulation', 'windows-doors', 'controls', 'ventilation'];
const MACHINE = ['heat-pump', 'heating', 'water-heating'];
const HEATS_WITH: Record<string, BillFuel> = { gas: 'gas', gasboiler: 'gas', oil: 'oil', propane: 'propane', electric: 'electricity', elecfurnace: 'electricity', heatpump: 'electricity', geothermal: 'electricity' };
export interface Checked { titles: string[]; v: Verified; unit: string }
/**
 * Every finished upgrade that the bills can judge. Jobs done within ten months of each other are judged together, because
 * no set of bills can tell them apart. New equipment can move use from one fuel to another, so it is judged on all the
 * home's fuels added up in kWh, and not at all while one of them is missing.
 */
export function checkUpgrades(needs: { title: string; category: string; status: string; done_on?: string | null }[], heating: string | null | undefined, bills: Bill[], daily: Daily): Checked[] {
  if (!daily.size) return [];
  const done = needs.filter((n) => n.status === 'done' && n.done_on && (SHELL.includes(n.category) || MACHINE.includes(n.category))).sort((a, b) => a.done_on!.localeCompare(b.done_on!));
  const groups: { first: string; last: string; jobs: typeof done }[] = [];
  for (const n of done) {
    const g = groups[groups.length - 1];
    if (g && toDay(n.done_on!) - toDay(g.last) < 300 * DAY) { g.last = n.done_on!; g.jobs.push(n); } else groups.push({ first: n.done_on!, last: n.done_on!, jobs: [n] });
  }
  const now = HEATS_WITH[heating ?? ''];
  // panels cut what the meter shows, so electricity bills from one side of a solar job are never set against the other
  const solar = needs.filter((n) => n.status === 'done' && n.done_on && n.category === 'solar').map((n) => n.done_on!).sort();
  return groups.flatMap((g, i) => {
    const o = { lastOn: g.last, since: groups[i - 1]?.last, until: groups[i + 1]?.first }, titles = g.jobs.map((n) => n.title);
    const had = BILL_FUELS.map((f) => f.value).filter((f) => bills.some((b) => b.fuel === f && b.end_on < g.first && (!o.since || b.start_on > o.since)));
    const switched = had.some((f) => f !== 'electricity' && f !== now) && (now !== undefined);
    const check = (f: BillFuel) => {
      if (f !== 'electricity' || !solar.length) return verify(f, bills, daily, g.first, o);
      if (solar.some((d) => d >= g.first && d <= g.last)) return null;
      const lo = [o.since, ...solar.filter((d) => d < g.first)].filter(Boolean).sort().pop(), hi = [o.until, ...solar.filter((d) => d > g.last)].filter(Boolean).sort()[0];
      return verify(f, bills, daily, g.first, { ...o, since: lo, until: hi });
    };
    const machine = g.jobs.some((n) => MACHINE.includes(n.category));
    // more electricity with no other fuel on file may only mean the old furnace is gone: that's not a job gone wrong
    const maybeMoved = (v: Verified) => v.pct < 0 && had.every((f) => f === 'electricity') && (machine || heating === 'heatpump' || heating === 'geothermal');
    if (!machine && !switched) {
      const v = now ? check(now) : null;
      return v && !maybeMoved(v) ? [{ titles, v, unit: fuelInfo(now).unit }] : [];
    }
    const needs2: BillFuel = g.jobs.some((n) => n.category === 'heat-pump' || n.category === 'water-heating') ? 'electricity' : now ?? 'electricity';
    const fuels = [...new Set<BillFuel>([needs2, ...had])], each = fuels.map((f) => ({ k: fuelInfo(f).gj * 277.78, v: check(f) }));
    if (each.some((x) => !x.v) || (each.length === 1 && maybeMoved(each[0].v!))) return [];
    // the fuels must cover the same stretch, or one season is set against another
    const D = each.map((x) => x.v!.days);
    if (Math.max(...D) - Math.min(...D) > 45) return [];
    const sum = (q: (v: Verified) => number) => each.reduce((s, x) => s + q(x.v!) * x.k, 0), expected = sum((v) => v.expected), saved = sum((v) => v.saved);
    const plusMinus = (Math.sqrt(each.reduce((s, x) => s + ((x.v!.plusMinus / 100) * x.v!.expected * x.k) ** 2, 0)) / expected) * 100, pct = (saved / expected) * 100;
    return [{ titles, unit: 'kWh of energy', v: { expected, actual: sum((v) => v.actual), saved, pct, days: Math.min(...D), bills: Math.max(...each.map((x) => x.v!.bills)), perYear: each.every((x) => x.v!.perYear !== null) ? sum((v) => v.perYear!) : null, plusMinus, clear: Math.abs(pct) > plusMinus } }];
  });
}

/* ------------------------------------------------------------------ benchmarks: homes like yours */

type Cell = [number, number[], number[], number[], number[], number, number[]];
export interface Bench { homes: number; rating: number[]; ach: number[]; heatM2: number[]; areaM2: number; loss: { air: number; ceiling: number; walls: number; foundation: number; windows: number }; where: 'area' | 'prov' | 'ca'; key: string }
export interface BenchData { area: Record<string, Record<string, Cell>>; prov: Record<string, Record<string, Cell>>; ca: Record<string, Record<string, Cell>>; beforeAfter: Record<string, { homes: number; dropPct: number[]; gj: number[] }> }
/** NRCan's file writes Newfoundland and Labrador as NF and Yukon as YK. */
const NRCAN_PROV: Record<string, string> = { NL: 'NF', YT: 'YK' };
export function benchFor(d: BenchData, postal: string | null | undefined, prov: string | null | undefined, era: string | null | undefined): Bench | null {
  if (!era) return null;
  const a = (postal ?? '').toUpperCase().slice(0, 2), p = NRCAN_PROV[prov ?? ''] ?? prov ?? '';
  const hit: [Cell | undefined, Bench['where'], string][] = [[d.area[a]?.[era], 'area', a], [d.prov[p]?.[era], 'prov', p], [d.ca.CA?.[era], 'ca', 'CA']];
  const f = hit.find((x) => x[0]);
  if (!f) return null;
  const c = f[0]!;
  return { homes: c[0], rating: c[1], ach: c[3], heatM2: c[4], areaM2: c[5], loss: { air: c[6][0], ceiling: c[6][1], walls: c[6][2], foundation: c[6][3], windows: c[6][4] }, where: f[1], key: f[2] };
}
export type Place = 'low' | 'mid' | 'high';
/** Where a value sits against the middle half of similar homes (lower is better for all of these). */
export const place = (v: number, q: number[]): Place => (v < q[0] ? 'low' : v > q[2] ? 'high' : 'mid');

/* ------------------------------------------------------------------ hourly data: plans and always-on load */

export interface HourRow { t: number; kwh: number }
export interface UsageProfile {
  from: string; to: string; hours: number; kwh: number;
  /** per month: [days with data, kWh, TOU off/mid/on, ULO overnight/off/mid/on] */
  months: Record<string, { days: number; kwh: number; tou: number[]; ulo: number[] }>;
  weekday: number[]; weekend: number[];
  /** kW still running in the quietest hours */
  always: number;
}

/** Easter Sunday (Gregorian). */
function easter(y: number): number {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 19 * l) / 433);
  const mo = Math.floor((h + l - 7 * m + 90) / 25), da = (h + l - 7 * m + 33 * mo + 19) % 32;
  return Date.UTC(y, mo - 1, da);
}
const nth = (y: number, m: number, dow: number, n: number) => { const d = new Date(Date.UTC(y, m, 1)); return Date.UTC(y, m, 1 + ((dow - d.getUTCDay() + 7) % 7) + (n - 1) * 7); };
const cache = new Map<number, Set<string>>();
/** Days the OEB prices as weekends: a holiday that falls on a weekend moves to the next weekday. */
export function ontarioHolidays(y: number): Set<string> {
  const hit = cache.get(y);
  if (hit) return hit;
  const may25 = new Date(Date.UTC(y, 4, 25));
  const victoria = Date.UTC(y, 4, 25 - ((may25.getUTCDay() + 6) % 7 || 7));
  const set = new Set<string>();
  const add = (t: number) => { let x = t; while ([0, 6].includes(new Date(x).getUTCDay()) || set.has(fromDay(x))) x += DAY; set.add(fromDay(x)); };
  add(Date.UTC(y, 0, 1)); add(nth(y, 1, 1, 3)); add(easter(y) - 2 * DAY); add(victoria); add(Date.UTC(y, 6, 1)); add(nth(y, 7, 1, 1)); add(nth(y, 8, 1, 1)); add(nth(y, 9, 1, 2)); add(Date.UTC(y, 11, 25)); add(Date.UTC(y, 11, 26));
  cache.set(y, set);
  return set;
}

const TZ: Record<string, string> = { ON: 'America/Toronto', QC: 'America/Toronto', BC: 'America/Vancouver', AB: 'America/Edmonton', SK: 'America/Regina', MB: 'America/Winnipeg', NB: 'America/Halifax', NS: 'America/Halifax', PE: 'America/Halifax', NL: 'America/St_Johns', YT: 'America/Whitehorse', NT: 'America/Yellowknife', NU: 'America/Iqaluit' };

export function touBucket(month: number, hour: number, off: boolean): 0 | 1 | 2 {
  if (off || hour < 7 || hour >= 19) return 0;
  const summer = month >= 5 && month <= 10, midday = hour >= 11 && hour < 17;
  return summer === midday ? 2 : 1;
}
export function uloBucket(hour: number, off: boolean): 0 | 1 | 2 | 3 {
  if (hour >= 23 || hour < 7) return 0;
  if (off) return 1;
  return hour >= 16 && hour < 21 ? 3 : 2;
}

/** Sums hourly readings into what the comparison needs. The readings themselves are never stored. */
export function profile(rows: HourRow[], prov = 'ON', local = false): UsageProfile | null {
  if (rows.length < 24 * 14) return null;
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: local ? 'UTC' : TZ[prov] ?? 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
  const months: UsageProfile['months'] = {};
  const seen = new Map<string, Set<string>>(), quiet = new Map<string, number[]>();
  const wd = Array.from({ length: 24 }, () => [0, 0]), we = Array.from({ length: 24 }, () => [0, 0]);
  let kwh = 0, lo = '9999', hi = '0';
  for (const r of rows) {
    const p = Object.fromEntries(fmt.formatToParts(new Date(r.t)).map((x) => [x.type, x.value]));
    const date = `${p.year}-${p.month}-${p.day}`, hour = Number(p.hour), key = `${p.year}-${p.month}`;
    const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
    const off = dow === 0 || dow === 6 || ontarioHolidays(Number(p.year)).has(date);
    const m = (months[key] ??= { days: 0, kwh: 0, tou: [0, 0, 0], ulo: [0, 0, 0, 0] });
    m.kwh += r.kwh; m.tou[touBucket(Number(p.month), hour, off)] += r.kwh; m.ulo[uloBucket(hour, off)] += r.kwh;
    let s = seen.get(key); if (!s) seen.set(key, (s = new Set())); s.add(date);
    const g = off ? we[hour] : wd[hour]; g[0] += r.kwh; g[1]++;
    if (hour >= 1 && hour < 5) { const q = quiet.get(date); if (q) q.push(r.kwh); else quiet.set(date, [r.kwh]); }
    kwh += r.kwh; if (date < lo) lo = date; if (date > hi) hi = date;
  }
  for (const [k, s] of seen) months[k].days = s.size;
  // the quietest night hour of each day, then the lower quarter of days: heating and charging nights drop out
  const mins = [...quiet.values()].map((v) => Math.min(...v)).sort((a, b) => a - b);
  const r2 = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
  for (const m of Object.values(months)) { m.kwh = r2(m.kwh, 1); m.tou = m.tou.map((v) => r2(v, 1)); m.ulo = m.ulo.map((v) => r2(v, 1)); }
  const avg = (a: number[][]) => a.map(([s, n]) => (n ? r2(s / n) : 0));
  return { from: lo, to: hi, hours: rows.length, kwh: r2(kwh, 0), months, weekday: avg(wd), weekend: avg(we), always: r2(mins[Math.floor(mins.length * 0.25)] ?? 0) };
}

export interface OntarioPlans { netFactor: number; tou: { off: number; mid: number; on: number }; ulo: { overnight: number; off: number; mid: number; on: number }; tiered: { t1: number; t2: number; winterKwh: number; summerKwh: number } }
export interface PlanCost { plan: 'tou' | 'tiered' | 'ulo'; perYear: number }
/** Electricity charge per year on each Ontario plan for this usage, after HST and the rebate. Delivery is the same on all three. */
export function comparePlans(p: UsageProfile, r: OntarioPlans): { costs: PlanCost[]; days: number } | null {
  let tou = 0, ulo = 0, tier = 0, days = 0;
  for (const [k, m] of Object.entries(p.months)) {
    const mo = Number(k.slice(5)), len = new Date(Date.UTC(Number(k.slice(0, 4)), mo, 0)).getUTCDate();
    if (m.days < 5) continue;
    days += m.days;
    tou += m.tou[0] * r.tou.off + m.tou[1] * r.tou.mid + m.tou[2] * r.tou.on;
    ulo += m.ulo[0] * r.ulo.overnight + m.ulo[1] * r.ulo.off + m.ulo[2] * r.ulo.mid + m.ulo[3] * r.ulo.on;
    const cap = (mo >= 5 && mo <= 10 ? r.tiered.summerKwh : r.tiered.winterKwh) * Math.min(1, m.days / len);
    const t1 = Math.min(m.kwh, cap);
    tier += t1 * r.tiered.t1 + (m.kwh - t1) * r.tiered.t2;
  }
  if (days < 28) return null;
  const s = (365.25 / days) * r.netFactor;
  const costs: PlanCost[] = [{ plan: 'tou', perYear: tou * s }, { plan: 'tiered', perYear: tier * s }, { plan: 'ulo', perYear: ulo * s }];
  return { costs: costs.sort((a, b) => a.perYear - b.perYear), days };
}
export const PLAN_NAME: Record<PlanCost['plan'], string> = { tou: 'Time-of-Use', tiered: 'Tiered', ulo: 'Ultra-Low Overnight' };
