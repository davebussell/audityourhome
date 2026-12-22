/** Bills and energy: entering bills, reading usage files, and showing what they say. */
import { h, mount, field, select, input, toast, formData, busy, chip } from './dom';
import { fmtDate, money } from './catalog';
import { BILL_FUELS, fuelInfo, billDays, fitBills, typicalYear, heatLoss, verify, benchFor, comparePlans, profile as makeProfile, place, heatPerM2, PLAN_NAME, fromDay, type Bill, type BillFuel, type BenchData, type Daily, type UsageProfile, type OntarioPlans } from './energy';
import { findings, benchWhere, type FindingInput } from './findings';
import { parseUsageFile } from './usage-file';
import { mappedArea } from './map-ui';
import ratePlans from '../../data/rate-plans.json';

type Row = Record<string, any>;
export interface CityInfo { slug: string; name: string; prov: string; station?: { id: string; name: string } | null; design?: number; price?: Partial<Record<BillFuel, number | null>> }
export interface EnergyCtx {
  home: Row | null; city: CityInfo | null; bills: Row[]; profile: UsageProfile | null; readonly: boolean;
  addBills(rows: Row[]): Promise<void>; removeBill(id: string): Promise<void>; saveProfile(p: UsageProfile): Promise<void>; removeProfile(): Promise<void>; reload(): Promise<void>; fail(e: unknown): void;
}
export type Analysis = FindingInput & { daily: Daily; station: string | null; problem: string | null; noArea: boolean };

const HOME_FUEL: Record<string, BillFuel> = { gas: 'gas', gasboiler: 'gas', oil: 'oil', propane: 'propane' };
const num = (n: number, d = 0) => n.toLocaleString('en-CA', { maximumFractionDigits: d });

/* ------------------------------------------------------------------ weather */

/** Daily mean temperatures from Environment and Climate Change Canada for the last five years, kept for the visit. */
export async function weather(station: string): Promise<Daily> {
  const key = `ayh-wx-${station}`, today = fromDay(Date.now());
  try { const c = JSON.parse(sessionStorage.getItem(key) ?? 'null'); if (c?.on === today) return new Map(c.d); } catch { /* fetch it */ }
  const from = fromDay(Date.now() - 1830 * 86400000);
  const q = new URLSearchParams({ f: 'json', CLIMATE_IDENTIFIER: station, datetime: `${from}/${today}`, limit: '2000', properties: 'LOCAL_DATE,MEAN_TEMPERATURE', skipGeometry: 'true' });
  const r = await fetch(`https://api.weather.gc.ca/collections/climate-daily/items?${q}`);
  if (!r.ok) throw new Error('weather');
  const j = (await r.json()) as { features: { properties: { LOCAL_DATE: string; MEAN_TEMPERATURE: number | null } }[] };
  const d: Daily = new Map(j.features.filter((f) => typeof f.properties.MEAN_TEMPERATURE === 'number').map((f) => [f.properties.LOCAL_DATE.slice(0, 10), f.properties.MEAN_TEMPERATURE as number]));
  try { sessionStorage.setItem(key, JSON.stringify({ on: today, d: [...d] })); } catch { /* full or private */ }
  return d;
}

const SIZE_SQFT: Record<string, number> = { small: 1000, medium: 1600, large: 2500, xlarge: 3500 };
/** Floor area in m² the benchmarks can be read against (they count the basement), or null when we'd be guessing. */
export function areaM2(home: Row | null, rooms: Row[]): number | null {
  const mapped = mappedArea(rooms), said = Number(home?.area_sqft) || 0, band = SIZE_SQFT[home?.size_band ?? ''] ?? 0;
  const sq = said || (mapped > 400 && mapped >= band * 0.75 ? mapped : 0);
  return sq ? sq * 0.0929 : null;
}

export async function analyse(o: { home: Row | null; city: CityInfo | null; bills: Row[]; profile: UsageProfile | null; rooms: Row[]; audits: Row[]; needs: Row[]; daily?: Daily }): Promise<Analysis> {
  const { home, city } = o;
  let daily: Daily = o.daily ?? new Map(), problem: string | null = null;
  if (o.bills.length && !o.daily) {
    if (!city?.station) problem = 'Choose your nearest city under Home details, so we can match your bills to its weather.';
    else { try { daily = await weather(city.station.id); } catch { problem = 'We couldn’t reach Environment Canada’s weather records just now. Your bills are safe; try again in a few minutes.'; } }
  }
  const { default: bench } = await import('../../data/energuide-bench.json');
  const bills = o.bills.map((b) => ({ fuel: b.fuel, start_on: b.start_on, end_on: b.end_on, usage: Number(b.usage), cost: b.cost == null ? null : Number(b.cost) })) as Bill[];
  const fits = BILL_FUELS.flatMap((f) => { const fit = daily.size ? fitBills(f.value, bills, daily) : null; return fit ? [{ fit, year: typicalYear(fit, daily), price: city?.price?.[f.value] ?? null }] : []; });
  const main = fits.find((f) => f.fit.fuel === (HOME_FUEL[home?.heating ?? ''] ?? 'electricity'));
  const loss = main && city?.design != null ? heatLoss(main.fit, home?.heating, home?.heating_age, city.design, home?.secondary ?? []) : null;
  const m2 = areaM2(home, o.rooms);
  const verified = o.needs.filter((n) => n.status === 'done' && n.done_on && !['health', 'other', 'solar'].includes(n.category)).flatMap((n) => {
    for (const f of new Set<BillFuel>([HOME_FUEL[home?.heating ?? ''] ?? 'electricity', 'electricity'])) { const v = daily.size ? verify(f, bills, daily, n.done_on) : null; if (v) return [{ title: n.title as string, v, unit: fuelInfo(f).unit }]; }
    return [];
  });
  const plans = home?.province === 'ON' && o.profile ? comparePlans(o.profile, ratePlans.ON as OntarioPlans) : null;
  return { home, audits: o.audits, needs: o.needs, rooms: o.rooms as never, fits, loss, bench: benchFor(bench as unknown as BenchData, home?.postal_code, home?.province, home?.era), heatM2: loss && main?.year && m2 ? heatPerM2(loss, main.year, main.fit.fuel, m2) : null, noArea: !m2, plans: plans?.costs ?? null, plansDays: plans?.days, hourly: o.profile, elecPrice: city?.price?.electricity ?? null, verified, daily, station: city?.station?.name ?? null, problem };
}

/* ------------------------------------------------------------------ views */

export function findingsView(a: Analysis, o: { readonly: boolean; limit?: number; addNeed(n: { title: string; category: string; item_key: string }): void }): HTMLElement {
  const fs = findings(a), list = o.limit ? fs.slice(0, o.limit) : fs;
  return h('ol', { class: 'fd-list' }, list.map((f, i) => h('li', { class: 'card fd' },
    h('span', { class: 'fd-n', 'aria-hidden': 'true' }, i + 1),
    h('div', null,
      h('h3', null, f.title), h('p', { class: 'small' }, f.why),
      h('p', { class: 'fd-foot' }, chip(f.basis, 'neutral'), f.link ? h('a', { href: f.link.href }, `${f.link.label} →`) : null,
        f.add && !o.readonly ? h('button', { type: 'button', class: 'linkish', on: { click: () => o.addNeed(f.add!) } }, 'Add to my plan') : null)),
  )));
}

/** One bar per bill: use a day, so long and short bills compare fairly. */
function bars(bills: Row[], fuel: BillFuel) {
  const rows = bills.filter((b) => b.fuel === fuel).sort((a, b) => a.start_on.localeCompare(b.start_on)).slice(-26), u = fuelInfo(fuel).unit;
  const v = rows.map((b) => Number(b.usage) / billDays(b as Bill)), top = Math.max(...v, 0.1);
  const mon = (b: Row) => new Date((Date.parse(`${b.start_on}T12:00:00Z`) + Date.parse(`${b.end_on}T12:00:00Z`)) / 2).toLocaleDateString('en-CA', { month: 'short', timeZone: 'UTC' });
  return h('figure', { class: 'eb' },
    h('figcaption', null, h('strong', null, `${fuelInfo(fuel).label} per day`), ` in ${u}, bill by bill`),
    h('div', { class: 'eb-plot', role: 'img', 'aria-label': `${fuelInfo(fuel).label} per day over ${rows.length} bills, from ${num(Math.min(...v), 1)} to ${num(top, 1)} ${u}. The bills are listed below.` },
      rows.map((b, i) => h('div', { class: 'eb-col', title: `${fmtDate(b.start_on)} to ${fmtDate(b.end_on)}: ${num(v[i], 1)} ${u} a day` }, h('span', { class: 'eb-v' }, num(v[i], v[i] < 10 ? 1 : 0)), h('span', { class: 'eb-bar', style: `height:${Math.max(1, (v[i] / top) * 100)}%` }), h('span', { class: 'eb-m' }, mon(b))))),
  );
}

function yearCard(x: Analysis['fits'][number]) {
  const y = x.year; if (!y) return null;
  const f = fuelInfo(x.fit.fuel), parts = [{ k: 'heat', label: 'Heating', v: y.heat }, { k: 'cool', label: 'Cooling', v: y.cool }, { k: 'base', label: x.fit.fuel === 'electricity' ? 'Everything else' : 'Hot water and cooking', v: y.base }].filter((p) => p.v > 0.5);
  return h('div', { class: 'card card-pad ey' },
    h('h3', null, `${f.label} in an average year`),
    h('p', { class: 'ey-big' }, h('strong', null, `${num(y.total)} ${f.unit}`), x.price ? ` about ${money(y.total * x.price)} at ${(x.price * 100).toFixed(1)}¢` : ''),
    h('div', { class: 'ey-bar', 'aria-hidden': 'true' }, parts.map((p) => h('span', { class: `k-${p.k}`, style: `width:${(p.v / y.total) * 100}%` }))),
    h('ul', { class: 'ey-key' }, parts.map((p) => h('li', null, h('span', { class: `sw k-${p.k}` }), `${p.label}: `, h('strong', null, `${Math.round((p.v / y.total) * 100)}%`), x.price ? `, ${money(p.v * x.price)}` : ''))),
    h('p', { class: 'meta' }, `${x.fit.bills} bills, ${fmtDate(x.fit.from)} to ${fmtDate(x.fit.to)}. ${x.fit.quality === 'good' ? 'The weather explains them well.' : 'An early look: a full year of bills will firm it up.'}`),
  );
}

function range(label: string, v: number, q: number[], unit: string, note: string) {
  const lo = Math.min(v, q[0]) * 0.75, hi = Math.max(v, q[2]) * 1.15, at = (n: number) => `${((n - lo) / (hi - lo)) * 100}%`, p = place(v, q);
  return h('div', { class: 'er' },
    h('p', { class: 'er-t' }, h('strong', null, label), h('span', null, `You: ${num(v)} ${unit}`)),
    h('div', { class: 'er-track', role: 'img', 'aria-label': `${label}: you ${num(v)}, middle half of similar homes ${num(q[0])} to ${num(q[2])} ${unit}` }, h('span', { class: 'er-mid', style: `left:${at(q[0])};right:calc(100% - ${at(q[2])})` }), h('span', { class: `er-you is-${p}`, style: `left:${at(v)}` })),
    h('p', { class: 'meta' }, `Middle half of similar homes: ${num(q[0])} to ${num(q[2])}. ${note}`));
}

function compareCard(a: Analysis) {
  const b = a.bench; if (!b) return null;
  const rating = a.audits.filter((x) => x.rating_gj != null && /^energuide|^renoclimat/.test(x.kind)).sort((x, y) => String(y.done_on ?? '').localeCompare(String(x.done_on ?? '')))[0];
  const loss = [['Air leaks', b.loss.air], ['Foundation', b.loss.foundation], ['Windows and doors', b.loss.windows], ['Walls', b.loss.walls], ['Ceiling', b.loss.ceiling]].sort((x, y) => Number(y[1]) - Number(x[1])) as [string, number][];
  return h('div', { class: 'card card-pad' },
    h('h3', null, 'Homes like yours'),
    h('p', { class: 'small' }, `${num(b.homes)} houses built in the same years, in ${benchWhere(b)}, measured by energy advisors before any upgrades.`),
    a.heatM2 ? range('Heat needed in a year', a.heatM2, b.heatM2, 'kWh per m²', 'Yours is worked out from your bills; theirs assumes a standard thermostat setting. Lower is better.') : h('p', { class: 'small er-need' }, a.noArea ? 'Add your floor area under Home details (count the basement) to see where your house sits.' : 'Add a year of heating bills to see where your house sits.'),
    rating ? range('EnerGuide rating', Number(rating.rating_gj), b.rating, 'GJ a year', 'From your evaluation. Lower is better.') : null,
    h('p', { class: 'er-t' }, h('strong', null, 'Where homes like yours lose heat')),
    h('ul', { class: 'el' }, loss.map(([k, v]) => h('li', null, h('span', null, k), h('span', { class: 'el-b' }, h('span', { style: `width:${v * 2.4}%` })), h('span', { class: 'el-v' }, `${v}%`)))),
    h('p', { class: 'meta' }, 'Source: Natural Resources Canada, EnerGuide Rating System open data, 2023 to 2025. Modelled for standard living conditions. People who book evaluations aren’t a random sample.'),
  );
}

function plansCard(a: Analysis) {
  const p = a.hourly; if (!p) return null;
  const top = Math.max(...p.weekday, ...p.weekend, 0.1), path = (v: number[]) => v.map((y, i) => `${i ? 'L' : 'M'}${(i / 23) * 230 + 5} ${74 - (y / top) * 66}`).join('');
  const svg = h('div', { class: 'eh' }); svg.innerHTML = `<svg viewBox="0 0 240 90" role="img" aria-label="Average electricity use by hour, weekdays and weekends"><path class="we" d="${path(p.weekend)}"/><path class="wd" d="${path(p.weekday)}"/><text x="5" y="87">midnight</text><text x="120" y="87" text-anchor="middle">noon</text><text x="235" y="87" text-anchor="end">11 p.m.</text></svg>`;
  return h('div', { class: 'card card-pad' },
    h('h3', null, 'Your day, hour by hour'),
    svg, h('ul', { class: 'ey-key' }, h('li', null, h('span', { class: 'sw k-wd' }), 'Weekdays'), h('li', null, h('span', { class: 'sw k-we' }), 'Weekends and holidays'), h('li', null, `Peak hour averages ${num(top, 1)} kWh`)),
    a.plans ? h('div', null, h('p', { class: 'er-t' }, h('strong', null, 'What each Ontario plan would cost you')),
      h('ul', { class: 'el' }, a.plans.map((c, i) => h('li', { class: i ? '' : 'is-best' }, h('span', null, PLAN_NAME[c.plan]), h('span', { class: 'el-b' }, h('span', { style: `width:${(c.perYear / a.plans![a.plans!.length - 1].perYear) * 100}%` })), h('span', { class: 'el-v' }, `${money(c.perYear)}/yr`)))),
      h('p', { class: 'meta' }, `Electricity charge only, after HST and the Ontario Electricity Rebate. Delivery is the same on all three. OEB prices from ${fmtDate(ratePlans.ON.effective)}; ${a.plansDays} days of your readings, scaled to a year.`)) : null,
  );
}

export function energyView(ctx: EnergyCtx): { el: HTMLElement; show(a: Analysis | null): void } {
  const out = h('div', { class: 'en-out' });
  const fuels = BILL_FUELS.filter((f) => ctx.bills.some((b) => b.fuel === f.value));
  const guess: BillFuel = fuels[0]?.value ?? HOME_FUEL[ctx.home?.heating ?? ''] ?? 'electricity';
  const fuelSel = select('fuel', BILL_FUELS.map((f) => ({ value: f.value, label: `${f.label} (${f.unit})` })), guess);
  const last = () => ctx.bills.filter((b) => b.fuel === (fuelSel as HTMLSelectElement).value).sort((a, b) => b.end_on.localeCompare(a.end_on))[0];
  const start = h('input', { type: 'date', name: 'start_on', required: true }), end = h('input', { type: 'date', name: 'end_on', required: true });
  const next = () => { const l = last(); start.value = l ? fromDay(Date.parse(`${l.end_on}T00:00:00Z`) + 86400000) : ''; };
  fuelSel.addEventListener('change', next); next();
  const btn = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Add bill');
  const form = h('form', { on: { submit: async (e: Event) => {
    e.preventDefault(); if (ctx.readonly) return;
    const f = formData(e.target as HTMLFormElement), n = (v: unknown) => { const x = parseFloat(String(v ?? '').replace(/[^0-9.]/g, '')); return Number.isFinite(x) ? x : null; };
    const row = { fuel: f.fuel, start_on: String(f.start_on), end_on: String(f.end_on), usage: n(f.usage), cost: n(f.cost), source: 'typed' };
    if (!row.start_on || !row.end_on || row.usage === null) return toast('Add both dates and the amount used.', 'err');
    const days = billDays(row as unknown as Bill);
    if (days < 2 || days > 100) return toast('Check the dates: a bill should cover between 2 and 100 days.', 'err');
    if (ctx.bills.some((b) => b.fuel === row.fuel && b.start_on <= row.end_on && b.end_on >= row.start_on)) return toast('Those dates overlap a bill you already added.', 'err');
    busy(btn, true, 'Saving…');
    try { await ctx.addBills([row]); toast('Bill added.'); await ctx.reload(); } catch (ex) { ctx.fail(ex); busy(btn, false); }
  } } },
    h('div', { class: 'grid-3' }, field('Bill for', fuelSel), field('From', start), field('To', end, 'The last day on the bill.')),
    h('div', { class: 'grid-3' }, field('Amount used', input('usage', '', { inputmode: 'decimal', required: true, placeholder: 'e.g. 312' })), field('Total ($, optional)', input('cost', '', { inputmode: 'decimal' }))),
    btn);

  const drop = h('input', { type: 'file', accept: '.xml,.csv,.txt,text/xml,text/csv', id: 'en-file' }), said = h('p', { class: 'small', role: 'status' });
  drop.addEventListener('change', async () => {
    const file = drop.files?.[0]; if (!file || ctx.readonly) return;
    if (file.size > 60e6) return void (said.textContent = 'That file is too big to read here. Download a shorter period.');
    said.textContent = 'Reading the file on your device…';
    try {
      const u = parseUsageFile(await file.text()), clash = (b: Bill) => ctx.bills.some((x) => x.fuel === b.fuel && x.start_on <= b.end_on && x.end_on >= b.start_on);
      const fresh = u.bills.filter((b) => !clash(b) && billDays(b) <= 100 && billDays(b) >= 2);
      const p = u.hours.length ? makeProfile(u.hours, ctx.home?.province ?? 'ON', u.local) : null;
      if (!fresh.length && !p) { said.textContent = 'Nothing new in this file: you already have bills for those dates, or it covers less than a full month.'; return; }
      if (fresh.length) await ctx.addBills(fresh.map((b) => ({ ...b, cost: b.cost ?? null, source: 'file' })));
      if (p) await ctx.saveProfile(p);
      toast(`Added ${fresh.length} ${fresh.length === 1 ? 'month' : 'months'}${p ? ' and your hourly pattern' : ''}.`);
      await ctx.reload();
    } catch (ex) { said.textContent = (ex as Error)?.message || 'We couldn’t read that file.'; } finally { drop.value = ''; }
  });

  const table = ctx.bills.length ? h('details', { class: 'card card-pad add' }, h('summary', null, `Your bills (${ctx.bills.length})`),
    h('div', { class: 'tbl-wrap' }, h('table', { class: 'bt' }, h('thead', null, h('tr', null, ['Fuel', 'From', 'To', 'Used', 'Total', ''].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', null, [...ctx.bills].sort((a, b) => b.start_on.localeCompare(a.start_on)).map((b) => h('tr', null, h('td', null, fuelInfo(b.fuel).label), h('td', null, fmtDate(b.start_on)), h('td', null, fmtDate(b.end_on)), h('td', null, `${num(Number(b.usage), 1)} ${fuelInfo(b.fuel).unit}`), h('td', null, b.cost != null ? money(Number(b.cost)) : ''),
        h('td', null, ctx.readonly ? null : h('button', { type: 'button', class: 'linkish danger', 'aria-label': `Delete the ${fuelInfo(b.fuel).label} bill from ${fmtDate(b.start_on)}`, on: { click: async () => { if (!confirm('Delete this bill?')) return; try { await ctx.removeBill(b.id); await ctx.reload(); } catch (ex) { ctx.fail(ex); } } } }, 'Delete')))))))) : null;

  const el = h('div', null,
    ctx.bills.length || ctx.profile ? h('div', { class: 'eb-row' }, fuels.map((f) => bars(ctx.bills, f.value))) : h('p', { class: 'empty' }, 'No bills yet. Add a year of them, newest or oldest first, and this page works out what goes to heating, how your house compares, and later whether an upgrade paid off.'),
    out,
    ctx.readonly ? null : h('details', { class: 'card card-pad add', open: !ctx.bills.length && !ctx.profile }, h('summary', null, 'Add a bill'), ctx.home ? form : h('p', null, h('a', { href: '#home' }, 'Add your home'), ' first.')),
    ctx.readonly || !ctx.home ? null : h('details', { class: 'card card-pad add' }, h('summary', null, 'Read a file from your utility'),
      h('p', { class: 'small' }, 'In Ontario, every rate-regulated electricity and gas utility lets you download your usage for free: look for “Green Button” or “Download my data” in your online account. Other utilities often have a CSV export.'),
      h('div', { class: 'field' }, h('label', { for: 'en-file' }, 'Green Button (.xml) or CSV file'), drop),
      h('p', { class: 'meta' }, 'The file is read on your device and never uploaded. We save the monthly totals and your average day, not the hourly readings.'), said,
      ctx.profile ? h('p', { class: 'small' }, `Hourly pattern on file: ${fmtDate(ctx.profile.from)} to ${fmtDate(ctx.profile.to)}. `, h('button', { type: 'button', class: 'linkish danger', on: { click: async () => { try { await ctx.removeProfile(); await ctx.reload(); } catch (ex) { ctx.fail(ex); } } } }, 'Delete it')) : null),
    table,
  );
  return { el, show(a) {
    if (!a) return mount(out, h('p', { class: 'small' }, 'Matching your bills to the weather…'));
    mount(out,
      a.problem ? h('p', { class: 'form-note' }, a.problem) : null,
      ctx.bills.length && !a.fits.length && !a.problem ? h('p', { class: 'form-note' }, 'Add at least five bills covering five months or more, and we can separate heating from everything else.') : null,
      a.fits.length ? h('div', { class: 'ey-row' }, a.fits.map(yearCard)) : null,
      h('div', { class: 'ey-row' }, compareCard(a), plansCard(a)),
      a.fits.length && a.station ? h('p', { class: 'meta' }, `Weather: daily temperatures at ${a.station}, Environment and Climate Change Canada. “An average year” is the average of the last ${a.fits[0].year?.years ?? 1} years there.`) : null);
  } };
}
