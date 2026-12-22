import test from 'node:test';
import assert from 'node:assert/strict';
import { fitBills, typicalYear, heatLoss, verify, benchFor, profile, comparePlans, ontarioHolidays, touBucket, uloBucket, billDays, fromDay, toDay, type Bill, type Daily } from './energy';
import { parseCsv, monthly } from './usage-file';
import bench from '../../data/energuide-bench.json';
import plans from '../../data/rate-plans.json';

const DAY = 86400000;
/** Ottawa-like daily means: a yearly wave plus repeatable day-to-day noise. */
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
const daily: Daily = new Map();
for (let t = Date.UTC(2023, 11, 1); t <= Date.UTC(2026, 10, 30); t += DAY) { const d = (t - Date.UTC(2024, 0, 20)) / DAY; daily.set(fromDay(t), 6.5 - 16.5 * Math.cos((2 * Math.PI * d) / 365.25) + rnd() * 9); }
const months = (from: [number, number], n: number) => Array.from({ length: n }, (_, i) => ({ s: Date.UTC(from[0], from[1] + i, 1), e: Date.UTC(from[0], from[1] + i + 1, 0) }));
const bill = (fuel: Bill['fuel'], s: number, e: number, f: (T: number) => number): Bill => { let u = 0; for (let t = s; t <= e; t += DAY) u += f(daily.get(fromDay(t))!); return { fuel, start_on: fromDay(s), end_on: fromDay(e), usage: u }; };
const gas = (k: number, b = 1.5) => (T: number) => b + k * Math.max(0, 16 - T);
const near = (a: number, b: number, pct: number, m = '') => assert.ok(Math.abs(a - b) <= Math.abs(b) * pct, `${m} ${a} vs ${b}`);

test('bill days count both ends', () => assert.equal(billDays({ start_on: '2026-01-01', end_on: '2026-01-31' }), 31));
test('gas bills give back the slope, base and balance point they were made from', () => {
  const f = fitBills('gas', months([2025, 0], 12).map((m) => bill('gas', m.s, m.e, gas(0.6))), daily)!;
  near(f.heat, 0.6, 0.02); near(f.base, 1.5, 0.05); assert.equal(f.hb, 16); assert.equal(f.quality, 'good'); assert.equal(f.cool, 0);
});
test('electricity with heating and cooling keeps both', () => {
  const f = fitBills('electricity', months([2024, 5], 18).map((m) => bill('electricity', m.s, m.e, (T) => 14 + 2.2 * Math.max(0, 14 - T) + 1.8 * Math.max(0, T - 18))), daily)!;
  near(f.heat, 2.2, 0.03); near(f.cool, 1.8, 0.1); near(f.base, 14, 0.05);
});
test('flat use reports no weather part', () => {
  const f = fitBills('electricity', months([2025, 0], 12).map((m, i) => ({ ...bill('electricity', m.s, m.e, () => 20), usage: 20 * 30 + (i % 3) * 12 })), daily)!;
  assert.equal(f.heat, 0); assert.equal(f.hb, null);
});
test('too few bills, or no weather for them, gives nothing', () => {
  assert.equal(fitBills('gas', months([2025, 0], 4).map((m) => bill('gas', m.s, m.e, gas(0.6))), daily), null);
  assert.equal(fitBills('gas', months([2025, 0], 12).map((m) => bill('gas', m.s, m.e, gas(0.6))), new Map()), null);
});
test('typical year splits use and adds up', () => {
  const f = fitBills('gas', months([2025, 0], 12).map((m) => bill('gas', m.s, m.e, gas(0.6))), daily)!;
  const y = typicalYear(f, daily)!;
  near(y.base, 1.5 * 365.25, 0.06); near(y.total, y.base + y.heat, 1e-9); assert.ok(y.heat > 1500 && y.heat < 3500); assert.equal(y.years, 3);
});
test('heat loss: slope in W/°C, at the design temperature', () => {
  const f = fitBills('gas', months([2025, 0], 12).map((m) => bill('gas', m.s, m.e, gas(0.6))), daily)!;
  const h = heatLoss(f, 'gas', 'new', -24)!;
  near(h.wPerC, (0.6 * 0.0375e9 * 0.95) / 86400, 0.02); near(h.designW, h.wPerC * 45, 1e-9);
  assert.equal(heatLoss(f, 'heatpump', 'new', -24), null); assert.equal(heatLoss(f, 'gas', 'new', -24, ['woodstove']), null); assert.equal(heatLoss(f, 'oil', 'new', -24), null);
});
test('verify finds a real saving, and does not find one that is not there', () => {
  const m = months([2024, 0], 34), cut = '2025-06-15', on = (k: number) => m.map((x) => bill('gas', x.s, x.e, x.e > toDay(cut) ? gas(k) : gas(0.6)));
  const v = verify('gas', on(0.48), daily, cut)!;
  near(v.pct, 18, 0.2); assert.ok(v.clear); assert.ok(v.saved > 0);
  const n = verify('gas', on(0.6), daily, cut)!;
  assert.ok(Math.abs(n.pct) < 3 && !n.clear);
  assert.equal(verify('gas', on(0.48).filter((b) => b.start_on > '2025-03-01'), daily, cut), null, 'needs a year before');
});
test('benchmarks fall back from area to province to Canada', () => {
  const b = bench as never;
  assert.equal(benchFor(b, 'K1S', 'ON', '1966-1980')!.where, 'area');
  assert.equal(benchFor(b, 'Z9Z', 'NL', '1966-1980')!.key, 'NF');
  assert.equal(benchFor(b, '', 'NU', '1966-1980')!.where, 'ca');
  assert.equal(benchFor(b, 'K1S', 'ON', null), null);
});
test('Ontario holidays 2026', () => {
  const h = ontarioHolidays(2026);
  for (const d of ['2026-01-01', '2026-02-16', '2026-04-03', '2026-05-18', '2026-07-01', '2026-08-03', '2026-09-07', '2026-10-12', '2026-12-25', '2026-12-28']) assert.ok(h.has(d), d);
  assert.equal(h.size, 10);
});
test('price periods', () => {
  assert.equal(touBucket(1, 8, false), 2); assert.equal(touBucket(1, 12, false), 1); assert.equal(touBucket(7, 12, false), 2); assert.equal(touBucket(7, 18, false), 1); assert.equal(touBucket(7, 19, false), 0); assert.equal(touBucket(1, 8, true), 0);
  assert.equal(uloBucket(23, false), 0); assert.equal(uloBucket(6, true), 0); assert.equal(uloBucket(7, false), 2); assert.equal(uloBucket(16, false), 3); assert.equal(uloBucket(21, false), 2); assert.equal(uloBucket(16, true), 1);
});
const hours = (from: number, days: number, f: (h: number) => number) => Array.from({ length: days * 24 }, (_, i) => ({ t: from + i * 3600000, kwh: f(new Date(from + i * 3600000).getUTCHours()) }));
test('flat use: every plan priced by hand', () => {
  const p = profile(hours(Date.UTC(2026, 0, 1), 31, () => 1), 'ON', true)!;
  assert.equal(p.kwh, 744); assert.equal(p.always, 1);
  const c = Object.fromEntries(comparePlans(p, plans.ON)!.costs.map((x) => [x.plan, x.perYear]));
  const k = (365.25 / 31) * plans.ON.netFactor;
  // January 2026: 21 working days, 10 weekend days and holidays
  near(c.tiered, 744 * 0.112 * k, 1e-6);
  near(c.tou, (21 * (12 * 0.091 + 6 * 0.146 + 6 * 0.189) + 10 * 24 * 0.091) * k, 1e-6);
  near(c.ulo, (31 * 8 * 0.037 + 10 * 16 * 0.091 + 21 * (11 * 0.146 + 5 * 0.377)) * k, 1e-6);
});
test('a night-charged car makes the overnight plan cheapest', () => {
  const p = profile(hours(Date.UTC(2026, 0, 1), 60, (h) => (h >= 23 || h < 6 ? 5 : 0.4)), 'ON', true)!;
  assert.equal(comparePlans(p, plans.ON)!.costs[0].plan, 'ulo');
});
test('UTC readings land on Ontario clock hours', () => {
  const p = profile(hours(Date.UTC(2026, 0, 5), 20, (h) => (h === 12 ? 10 : 0)), 'ON')!; // 12:00 UTC = 7 a.m. Toronto
  assert.equal(p.weekday[7], 10); assert.equal(p.weekday[12], 0);
});
test('CSV bills, with overlapping ends', () => {
  const f = parseCsv('Start Date,End Date,Usage (m3),Cost ($)\n2025-11-05,2025-12-05,210,"$1,095.10"\n2025-12-05,2026-01-06,320,140\n2026-01-06,2026-02-04,335,150');
  assert.equal(f.kind, 'bills'); assert.equal(f.fuel, 'gas'); assert.equal(f.bills[0].end_on, '2025-12-04'); assert.equal(f.bills[0].cost, 1095.1); assert.equal(f.bills[2].end_on, '2026-02-04');
});
test('CSV hourly readings', () => {
  const rows = hours(Date.UTC(2026, 0, 1), 31, () => 0.5).map((r) => `${new Date(r.t).toISOString().slice(0, 16).replace('T', ' ')},0.5`);
  const f = parseCsv(`Date/Time,kWh\n${rows.join('\n')}`);
  assert.equal(f.kind, 'hourly'); assert.equal(f.hours.length, 744); assert.equal(f.bills[0].usage, 372); assert.ok(f.local);
});
test('ambiguous dates are refused, settled ones are read', () => {
  assert.throws(() => parseCsv('Date,kWh\n01/02/2026,300\n02/02/2026,310\n03/02/2026,305'), /two ways/);
  assert.equal(parseCsv('Date,kWh\n15/01/2026,300\n15/02/2026,310\n15/03/2026,305').bills[1].start_on, '2026-02-15');
});
test('months with gaps are left out', () => assert.equal(monthly(hours(Date.UTC(2026, 0, 1), 20, () => 1).map((r) => ({ t: r.t, v: 1 })), 'electricity', true).length, 0));
