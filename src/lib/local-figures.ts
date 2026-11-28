/**
 * Figures a place page works out at build time from the calculators' own data: the city's climate normals, its
 * design temperature and its energy prices, run through the same typical-house model as the planner and the calculators.
 *
 * Why this exists: the service-in-a-city pages are written offline (tools/local-pages/gen_pages.py) from census and
 * program research, and several kinds had little on them that changes from one city to the next. The publishing gate
 * (tools/thin/gate.mjs) asks every such page for 150 words of its own. These blocks are those words, and they are
 * numbers nobody else publishes for the place, so a price or climate update rewrites them with the rest of the site.
 *
 * Rules: never type a figure in here; build every sentence from the data. A block for one service must not repeat a
 * sentence another service's block uses for the same city (the gate counts a sentence on two of a city's pages as
 * that city's shared block, not as either page's own).
 */
import { CALC_CITIES, resolvePrices, enginePrices, defaultSystem, climateOf, pricesCheckedWords, SOURCES, HEALTH, type CalcCity } from './calc/data';
import {
  MODEL, GJ_PER_KWH, baselineDemandGJ, heatingCost, waterHeatingDemand, waterHeaterCost, coolingKwh, defaultAcTons, maxRhNoCondensation,
  type Vintage, type SystemKey, type WindowKey, type WaterHeaterKey,
} from './calc/engine';
import { TYPICAL, TYPICAL_LINE } from './calc/pages/common';
import { upgradePayload, typicalUpgrade } from './calc/pages/upgrade';
import { int, qty, money, gj, unitPrice, esc } from './calc/format';

export interface FigureBlock {
  id: string;
  /** index of the generated section this block follows; the last one when missing */
  after?: number;
  h2: string;
  html: string;
  faq?: { q: string; a: string }[];
  sources: { label: string; href: string }[];
}

/* ------------------------------------------------------------------ wording helpers */

const MINUS = '−';
/** −22.5°C, −15°C: the service pages' style (no space, no trailing zero). */
export const deg = (t: number) => `${t < 0 ? MINUS : ''}${Number.isInteger(Math.abs(t)) ? Math.abs(t) : Math.abs(t).toFixed(1)}°C`;
const p = (...parts: (string | null | false | undefined)[]) => `<p>${parts.filter(Boolean).join(' ')}</p>`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "SAINT JOHN A" → "Saint John Airport"; "VANCOUVER INT'L A" → "Vancouver International Airport". */
export function stationWords(raw: string): string {
  const KEEP = new Set(['CDA', 'WPCP', 'WPCC', 'WWTP', 'STP', 'CS', 'RCS', 'MOE', 'U']);
  const words = String(raw ?? '').trim().split(/\s+/);
  return words.map((w, i) => {
    if (w === 'A' && i === words.length - 1) return 'Airport';
    if (/^INT'?L$/.test(w)) return 'International';
    if (KEEP.has(w)) return w;
    return w.toLowerCase().replace(/(^|[\/\-.(])([a-zà-ÿ])/g, (_m, a: string, b: string) => a + b.toUpperCase());
  }).join(' ').replace(/\bSt (?=[A-Z])/g, 'St. ');
}
/** The station as it reads after "at": "Saint John Airport", "the Oshawa WPCP climate station (10.9 km away)". */
function stationAt(raw: string, km = 0): string {
  const name = stationWords(raw);
  const base = /Airport$/.test(name) ? name : /Station$/.test(name) ? `the ${name}` : `the ${name} climate station`;
  return km > 20 ? `${base}, ${km} km away,` : base;
}
const about = (v: number) => (v < 1.5 ? 'about one' : `about ${Math.round(v)}`);
/** "about 14 nights below −20°C and about 66 below −10°C", scaled down for milder places. */
function coldNights(n10: number, n20: number): string {
  if (n20 >= 1.5) return `${about(n20)} nights below ${MINUS}20°C and ${about(n10)} below ${MINUS}10°C`;
  if (n10 >= 1.5) return `${about(n10)} nights below ${MINUS}10°C and ${n20 < 0.5 ? 'almost none' : 'about one'} below ${MINUS}20°C`;
  return `${n10 < 0.5 ? 'almost no nights' : 'about one night'} below ${MINUS}10°C`;
}

const NORMALS = { label: 'Environment and Climate Change Canada — Canadian Climate Normals 1981–2010', href: 'https://climate.weather.gc.ca/climate_normals/index_e.html' };
const src = (id: string, label: string) => ({ label, href: SOURCES[id]?.url ?? '' });
const clean = (list: { label: string; href: string }[]) => list.filter((s) => s.href);

const SYS_WORDS: Partial<Record<SystemKey, string>> = {
  gasFurnaceMid: 'a mid-efficiency gas furnace',
  electricResistance: 'electric baseboards',
  oilFurnaceMid: 'a mid-efficiency oil furnace',
};
const UNIT_WORDS: Record<string, string> = { 'm³': 'm³ of natural gas', kWh: 'kWh of electricity', L: 'litres of heating oil' };
const UNIT_ONE: Record<string, string> = { 'm³': 'cubic metre of gas', kWh: 'kilowatt-hour', L: 'litre of oil' };

const cityOf = (slug: string): CalcCity | null => CALC_CITIES.find((c) => c.slug === slug) ?? null;

const norm = (t: string) => t.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/\b(inc|ltd|corp|limited)\b\.?/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
/**
 * The city's own utility when the price record is that utility's, else null. Most provinces have one price record (Ontario's
 * is Toronto Hydro's, Alberta's is ENMAX's), so in London or Red Deer the prices are a stand-in and the page has to say so.
 */
function ownUtility(cityUtil: string | null | undefined, priceUtil: string): string | null {
  if (!cityUtil) return null;
  const b = norm(priceUtil);
  const hit = cityUtil.split('/').map((x) => x.trim()).find((a) => { const n = norm(a); return !!n && (n.includes(b) || b.includes(n)); });
  return hit ? hit.split('(')[0].trim() : null;
}
const demandFor = (hdd: number, vintage: Vintage = TYPICAL.vintage) =>
  baselineDemandGJ({ vintage, floorAreaM2: TYPICAL.areaM2, hdd, type: TYPICAL.type });

/* ------------------------------------------------------------------ heat loss: a scale check */

/** The temperature the building code sizes heating to hold in living spaces (NBC 2020, Article 9.33.3.1). */
const INDOOR_DESIGN_C = 22;
/** Heat lost per degree of indoor-outdoor difference (W/K), from the yearly heat need spread over the degree-days. */
const wattsPerDegree = (hdd: number, vintage: Vintage) => (demandFor(hdd, vintage) * 1e9) / (hdd * 86400);
const designKw = (hdd: number, designHeat: number, vintage: Vintage) => (wattsPerDegree(hdd, vintage) * (INDOOR_DESIGN_C - designHeat)) / 1000;
const kwWords = (kw: number) => { const r = Math.round(kw * 2) / 2; return `${Number.isInteger(r) ? r : r.toFixed(1)} kW`; };
const btuWords = (kw: number) => `${int(Math.round((kw * 3412.14) / 1000) * 1000)} BTU/h`;
const loadWords = (kw: number) => `${kwWords(kw)} (${btuWords(kw)})`;

function heatLoss(city: CalcCity, rawName: string): FigureBlock {
  const name = esc(rawName);
  const cl = climateOf(city);
  const demand = demandFor(cl.hdd);
  const typical = designKw(cl.hdd, cl.designHeat, TYPICAL.vintage);
  const old = designKw(cl.hdd, cl.designHeat, 'pre-1946');
  const newer = designKw(cl.hdd, cl.designHeat, '1996-2010');
  const janShare = Math.round((100 * (INDOOR_DESIGN_C - cl.janMean)) / (INDOOR_DESIGN_C - cl.designHeat));
  const html = [
    p(`Before the calculation is done, you can get a rough sense of scale from the model our calculators use: ${TYPICAL_LINE}.`,
      `Over the ${int(cl.hdd)} heating degree-days of an average ${name} year it needs about ${gj(demand)} of heat (about ${qty(demand / GJ_PER_KWH)} kWh).`,
      `Stretched to the design day, with ${INDOOR_DESIGN_C}°C indoors (the temperature the building code sizes heating to hold) and ${deg(cl.designHeat)} outside, the same house loses heat at roughly <strong>${loadWords(typical)}</strong>.`),
    p('House age moves the figure more than anything else.',
      `For the same size of house in ${name}, the model gives about ${loadWords(old)} if it was built before 1946 and about ${loadWords(newer)} if it was built between 1996 and 2010.`),
    p('The design day is rare.',
      `At ${stationAt(city.eccc.station, city.eccc.km)} an average year has ${coldNights(cl.nights10, cl.nights20)} (ECCC 1981–2010 normals), and at the January average of ${deg(cl.janMean)} the house needs about ${janShare}% of its design-day heat.`,
      'A heat pump or furnace matched to the calculation spends most of the heating season running below full output; one sized well above it cycles on and off instead, which costs comfort and efficiency.'),
    p('Treat these as a scale check, not a size.',
      "They come from typical yearly heat use by house age (Natural Resources Canada's energy use database) spread over the local degree-days, so they know nothing about your windows, your air leakage or an addition.",
      'The F280 calculation measures those room by room, and takes no credit for sunshine or for the heat people and appliances give off, so its total will differ.',
      "If a quote's capacity is far above these figures for an ordinary house, ask to see the F280 report behind it.",
      `<a href="/calculators/energy-costs/${city.slug}/">What that heat costs in ${name}</a>.`),
  ].join('');
  return {
    id: 'scale-check',
    after: 0,
    h2: `A scale check for ${rawName}: what the number tends to be`,
    html,
    faq: [{
      q: `How big a heat pump or furnace does a typical house in ${rawName} need?`,
      a: `It depends on the house, which is what the F280 calculation settles. As a scale check, our model of ${TYPICAL_LINE} puts the design-day heat loss in ${rawName} near ${loadWords(typical)} at ${deg(cl.designHeat)}. The same size of house built before 1946 comes out near ${kwWords(old)}, and one built between 1996 and 2010 near ${kwWords(newer)}.`,
    }],
    sources: clean([
      src('nrcan-ceud-t33', 'NRCan — Comprehensive Energy Use Database 2023, heating requirement per floor area by house age (Ontario residential Table 33)'),
      NORMALS,
    ]),
  };
}

/* ------------------------------------------------------------------ energy bills: what a typical year looks like */

function bills(city: CalcCity, rawName: string): FigureBlock {
  const name = esc(rawName);
  const cl = climateOf(city);
  const rp = resolvePrices(city);
  const prices = enginePrices(rp);
  const demand = demandFor(cl.hdd);
  const sys = defaultSystem(city);
  const main = heatingCost(demand, sys, cl.hdd, prices, 'now');
  // a second system, so a reader on the other common fuel finds their house too
  const hs = city.heatingShares as { gas: number | null; oil: number | null };
  const oilFirst = !!prices.oil && (!prices.gas || (hs.oil != null && (hs.gas == null || hs.oil >= hs.gas)));
  const otherSys: SystemKey | null = sys !== 'electricResistance' ? 'electricResistance'
    : oilFirst ? 'oilFurnaceMid'
    : prices.gas ? 'gasFurnaceMid' : null;
  const other = otherSys ? heatingCost(demand, otherSys, cl.hdd, prices, 'now') : null;
  const line = (h: typeof main) => `about ${qty(h.units)} ${UNIT_WORDS[h.unit] ?? h.unit}${h.cost !== null ? ` (${money(h.cost)})` : ''}`;

  const whType: WaterHeaterKey = sys === 'gasFurnaceMid' ? 'gasTank' : 'electricTank';
  const water = waterHeatingDemand(3, cl.annualMean);
  const wh = waterHeaterCost(whType, water.gj, prices, 'now');
  const tons = defaultAcTons(TYPICAL.areaM2);
  const ac = coolingKwh({ cdd18: cl.cdd18, designCool: cl.designCool, capacityBtuh: tons * 12000, seer: MODEL.cooling.seerByAge['2006to2022'] });
  const acCost = ac.kwh * (prices.electricity.variable ?? 0);
  const acPart = ac.kwh >= 100
    ? `and a central air conditioner, where there is one, about ${qty(ac.kwh)} kWh (${money(acCost)}) in an average ${name} summer`
    : `and air conditioning barely registers on a ${name} bill: about ${qty(ac.kwh)} kWh in an average summer for a central unit`;

  const util = (city as { utilities?: { electricity?: string | null; gas?: string | null } }).utilities ?? {};
  const elecPriced = rp.elec.utility.split('(')[0].split(',')[0].trim();
  const gasPriced = rp.gas ? rp.gas.utility.split('(')[0].split(' - ')[0].split(',')[0].trim().replace(/\s+natural gas$/i, '') : null;
  const elecOwn = ownUtility(util.electricity, elecPriced);
  const gasOwn = gasPriced ? ownUtility(util.gas, gasPriced) : null;
  const avg = unitPrice(rp.elec.avg, 'kWh'), one = unitPrice(rp.elec.variable, 'kWh');
  const elecLine = elecOwn
    ? (rp.elec.tierHigher
      ? `${esc(elecOwn)} electricity averages about ${avg} on a 1,000 kWh month, and one more kilowatt-hour costs about ${one}, because use above the first step is billed at a higher price.`
      : `${esc(elecOwn)} electricity averages about ${avg} once the fixed charges are spread over a 1,000 kWh month, but one more kilowatt-hour costs about ${one}.`)
    : `These figures price electricity at ${esc(elecPriced)} rates, the stand-in our calculators use for ${esc(city.provName)}: about ${avg} on average for a 1,000 kWh month and about ${one} for one more kilowatt-hour.`
      + (util.electricity ? ` Charges from ${esc(util.electricity.replace(/\s*\/\s*/g, ' or '))} differ somewhat, so read both numbers off your own bill.` : '');
  const gasLine = !rp.gas || !gasPriced ? null
    : gasOwn
      ? `${esc(gasOwn)} natural gas works out to about ${unitPrice(rp.gas.now, 'm³')} with the fixed charges in, and about ${unitPrice(rp.gas.variable, 'm³')} for one more cubic metre.`
      : `Natural gas is priced at ${esc(gasPriced)} rates: about ${unitPrice(rp.gas.now, 'm³')} with the fixed charges in and about ${unitPrice(rp.gas.variable, 'm³')} for one more cubic metre.`
        + (util.gas ? ` ${esc(util.gas.split('(')[0].trim())} sets its own prices, so use the ones on your bill.` : '');
  const checked = pricesCheckedWords(rp);

  const html = [
    p(`${cap(TYPICAL_LINE)} needs about ${gj(demand)} of heat in an average ${name} year.`,
      `With ${SYS_WORDS[sys]} that takes ${line(main)} at prices checked ${checked}${other && otherSys ? `; with ${SYS_WORDS[otherSys]}, ${line(other)}` : ''}.`),
    p(`Hot water for three people adds about ${qty(wh.units)} ${UNIT_WORDS[wh.unit] ?? wh.unit}${wh.cost !== null ? ` (${money(wh.cost)})` : ''} with ${whType === 'gasTank' ? 'a standard gas tank' : 'an electric tank'}, ${acPart}.`,
      `Those are the lines to find in your own 12 months: if your heating use is well above ${qty(main.units)} ${main.unit} for a house of this size and age, the gap is what an energy evaluation should explain, and if it is well below, the house is already doing better than typical.`),
    p(elecLine, gasLine,
      `Value a saving at the price of one more ${UNIT_ONE[main.unit] ?? 'unit'}, not the average: the fixed charges stay the same when you use less.`),
    p(`<a href="/calculators/energy-costs/${city.slug}/">Put your own bills into the ${name} heating cost calculator</a>, which uses the same model and prices.`),
  ].join('');
  const sources = [
    { label: `Electricity prices, ${elecPriced}`, href: rp.elec.tariffSources[0] ?? rp.elec.source ?? '' },
    ...(rp.gas && gasPriced ? [{ label: `Natural gas prices, ${gasPriced}`, href: rp.gas.source ?? '' }] : []),
    src('nrcan-ceud-t33', 'NRCan — Comprehensive Energy Use Database 2023, heating requirement per floor area by house age (Ontario residential Table 33)'),
    NORMALS,
  ];
  return { id: 'typical-year', h2: `What a year of energy costs a typical house in ${rawName}`, html, sources: clean(sources) };
}

/* ------------------------------------------------------------------ carbon monoxide: when the risk peaks */

function carbonMonoxide(city: CalcCity, rawName: string): FigureBlock {
  const name = esc(rawName);
  const cl = climateOf(city);
  const hs = city.heatingShares as { geo: string | null; gas: number | null; electricity: number | null; oil: number | null; wood: number | null; heatPump: number | null };
  const cold = cl.nights10 >= 10;
  const parts = [
    p(`At ${stationAt(city.eccc.station, city.eccc.km)} an average year has ${coldNights(cl.nights10, cl.nights20)} (ECCC 1981–2010 normals).`,
      cold
        ? 'Those are the nights a furnace, boiler or wood stove burns longest, the windows stay shut and cars are warmed up before they leave, so they are also the nights when a blocked vent or chimney, a back-drafting appliance or an engine idling in an attached garage is most dangerous.'
        : `Deep cold is rare, so the risk in ${name} is spread over a long, damp heating season instead: ${int(cl.hdd)} heating degree-days of furnaces, fireplaces and water heaters running with the windows closed.`),
  ];
  const sources = [NORMALS];
  // Where Statistics Canada publishes no gas, oil or wood share (the generated section then has no fuel sentence), say what
  // the published electric shares mean for carbon monoxide.
  if (hs.geo && hs.gas == null && hs.oil == null && hs.wood == null && (hs.electricity != null || hs.heatPump != null)) {
    const bits = [
      hs.electricity != null ? `electricity as the main heating energy for ${Math.round(hs.electricity)}% of households` : null,
      hs.heatPump != null ? `a heat pump as the main heating system for ${Math.round(hs.heatPump)}%` : null,
    ].filter(Boolean).join(' and ');
    parts.push(p(`Statistics Canada's 2023 figures for the ${esc(hs.geo)} area show ${bits}, and publish no reliable share for gas, oil or wood.`,
      'Electric heat makes no carbon monoxide, so in those homes the alarm is there for everything else that burns fuel: a wood or pellet stove, an oil or propane appliance, a fireplace, a vehicle or snowblower in an attached garage, or a generator or barbecue run too close to the house during an outage.'));
    sources.push({ label: 'Statistics Canada — Households and the Environment Survey 2023, primary heating systems (table 38-10-0286-01)', href: 'https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=3810028601' });
  }
  return { id: 'risk-peaks', after: 2, h2: `When the risk peaks in ${rawName}`, html: parts.join(''), sources: clean(sources) };
}

/* ------------------------------------------------------------------ mould: the humidity a window can take */

const rhLimit = (k: WindowKey, tOut: number) => Math.floor(maxRhNoCondensation(21, tOut, MODEL.envelope.windowU[k].u, HEALTH.humidity.hIn));
const HUMIDITY_RULE = `Mould needs moisture, and in winter the first place indoor moisture shows is the windows. Health Canada and CMHC advise keeping indoor humidity between ${HEALTH.humidity.rangeLow}% and ${HEALTH.humidity.rangeHigh}%, and CMHC says about ${HEALTH.humidity.coldTarget}% once it is below ${deg(HEALTH.humidity.coldThresholdC)} outside.`;
const HUMIDITY_ACT = 'The bottom edge of the glass and the frame run colder than the centre and fog sooner, which is why the cold-weather advice is lower than these figures. Water on the sills most cold mornings means the house is past its limit: run the bathroom and kitchen fans longer, check that the dryer vents outdoors, and have the ventilation looked at before mould takes hold on window frames, in closets and in outside corners.';
const humiditySources = () => clean([
  src('hc-humidity', 'Health Canada — Reduce humidity, moisture and mould in your home (30% to 50% relative humidity)'),
  src('cmhc-mould-kit', 'CMHC — Mould in Housing information kit (30% humidity below −10°C)'),
  src('nrc-cbd4', 'National Research Council — Canadian Building Digest 4, Condensation on inside window surfaces'),
  NORMALS,
]);
const windowLines = (jan: number, design: number, designWords: string) => {
  const dc = { jan: rhLimit('doubleClear', jan), design: rhLimit('doubleClear', design) };
  const le = { jan: rhLimit('doubleLowE', jan), design: rhLimit('doubleLowE', design) };
  return {
    dc, le,
    text: `At that January average, the centre of a clear double-glazed window from the 1970s to 1990s stays dry up to about ${dc.jan}% indoor humidity at 21°C; ${designWords} the limit falls to about ${dc.design}%. Low-e, argon-filled double glazing raises those limits to about ${le.jan}% and ${le.design}%.`,
  };
};

function mould(city: CalcCity, rawName: string): FigureBlock {
  const name = esc(rawName);
  const cl = climateOf(city);
  const mild = cl.nights10 < 3;
  const w = windowLines(cl.janMean, cl.designHeat, `on a design-cold night of ${deg(cl.designHeat)}`);
  const local = mild
    ? p(`${name} averages ${deg(cl.janMean)} in January, and at ${stationAt(city.eccc.station, city.eccc.km)} an average year has ${coldNights(cl.nights10, cl.nights20)} (ECCC 1981–2010 normals), so the winter problem here is damp air rather than dry.`,
      w.text,
      'Mild, wet winters make those limits easy to pass: keep humidity toward the low end of the range, and run bath and kitchen fans or the HRV long enough to carry shower and cooking moisture out.')
    : p(`${name} averages ${deg(cl.janMean)} in January, and at ${stationAt(city.eccc.station, city.eccc.km)} an average year has ${coldNights(cl.nights10, cl.nights20)} (ECCC 1981–2010 normals).`,
      w.text);
  return {
    id: 'winter-humidity',
    after: 0,
    h2: `Winter humidity in ${rawName}: where condensation starts`,
    html: p(HUMIDITY_RULE) + local + p(HUMIDITY_ACT, `<a href="/calculators/home-health/${city.slug}/">Humidity limits for your own windows in ${name}</a>.`),
    faq: [{
      q: `Why do my windows sweat in winter in ${rawName}?`,
      a: `Because the indoor air is holding more moisture than cold glass can take. At the January average in ${rawName}, ${deg(cl.janMean)}, clear double glazing starts to fog at about ${w.dc.jan}% humidity at the centre of the glass, and sooner at the edges; at ${deg(cl.designHeat)} it is about ${w.dc.design}%. Condensation that keeps coming back feeds mould on frames and sills, so lower the humidity or improve the ventilation first.`,
    }],
    sources: humiditySources(),
  };
}

/** The same block for an area page (tools/areas/gen_areas.py data): its climate normal and building-code design temperatures. */
export interface AreaClimate {
  eccc: { station: string; km: number; janMean: number; point: { label: string } }[];
  nbc: { location: string; jan25: number }[];
}
function areaMould(area: { slug: string; inName: string; climate?: AreaClimate }): FigureBlock | null {
  const e = area.climate?.eccc?.[0];
  const rows = area.climate?.nbc ?? [];
  if (!e || !rows.length) return null;
  const lo = rows.reduce((a, b) => (b.jan25 < a.jan25 ? b : a));
  const hi = rows.reduce((a, b) => (b.jan25 > a.jan25 ? b : a));
  const range = lo.jan25 === hi.jan25
    ? `is ${deg(lo.jan25)} at ${esc(lo.location)}`
    : `runs from ${deg(hi.jan25)} at ${esc(hi.location)} to ${deg(lo.jan25)} at ${esc(lo.location)}`;
  const w = windowLines(e.janMean, lo.jan25, `on a design-cold night of ${deg(lo.jan25)}`);
  const inName = esc(area.inName);
  return {
    id: 'winter-humidity',
    after: 0,
    h2: `Winter humidity in ${area.inName}: where condensation starts`,
    html: p(HUMIDITY_RULE)
      + p(`In ${inName}, January averages ${deg(e.janMean)} at ${stationAt(e.station)} (ECCC 1981–2010 normals), and the National Building Code's January design temperature ${range}.`, w.text)
      + p(HUMIDITY_ACT),
    faq: [{
      q: `Why do my windows sweat in winter in ${area.inName}?`,
      a: `Because the indoor air is holding more moisture than cold glass can take. At the January average of ${deg(e.janMean)} at ${stationAt(e.station)}, clear double glazing starts to fog at about ${w.dc.jan}% humidity at the centre of the glass, and sooner at the edges; on a design-cold night of ${deg(lo.jan25)} it is about ${w.dc.design}%. Condensation that keeps coming back feeds mould on frames and sills, so lower the humidity or improve the ventilation first.`,
    }],
    sources: humiditySources(),
  };
}

/* ------------------------------------------------------------------ blower door: what the leaks cost */

function blowerDoor(city: CalcCity, rawName: string): FigureBlock {
  const name = esc(rawName);
  const cl = climateOf(city);
  const rp = resolvePrices(city);
  const prices = enginePrices(rp);
  const demand = demandFor(cl.hdd);
  const sys = defaultSystem(city);
  const share = MODEL.envelope.air.leakShareOfHeatLoss;
  const leak = heatingCost(demand * share, sys, cl.hdd, prices, 'variable');
  const air = typicalUpgrade(upgradePayload(city), sys).measures.find((m) => m.key === 'airSealing');
  const cut = Math.round(MODEL.envelope.air.reductionDefault * 100);
  const html = [
    p(`Natural Resources Canada says air leakage is typically about ${Math.round(share * 100)}% of a house's heat loss.`,
      `For ${TYPICAL_LINE}, that is about ${gj(demand * share)} of the ${gj(demand)} it needs in an average ${name} year${leak.cost !== null ? `: roughly ${money(leak.cost)} of heat a year with ${SYS_WORDS[sys]}, at today's price of one more ${UNIT_ONE[leak.unit] ?? 'unit'}` : ''}.`),
    air && air.dollars !== null
      ? p(`Cutting that leakage by ${cut}%, a reduction rebate programs commonly pay for, saves about ${money(air.dollars)} a year in ${name} (about ${qty(air.units)} ${air.unit}), after the ${Math.round((1 - MODEL.envelope.F.aboveGrade) * 100)}% our calculators trim from every estimated saving to stay conservative.`,
        'The test before the work shows where the leaks are, and the test after it is the proof of the cut.',
        `<a href="/calculators/upgrade-payback/${city.slug}/">Air sealing and insulation payback in ${name}</a>.`)
      : null,
  ].filter(Boolean).join('');
  return {
    id: 'leak-cost',
    after: 0,
    h2: `What the leaks cost in ${rawName}`,
    html,
    sources: clean([
      src('nrcan-kthi-s9', 'NRCan — Keeping the Heat In, Section 9 (about 25 percent of heat loss can be due to air leakage)'),
      src('nrcan-ceud-t33', 'NRCan — Comprehensive Energy Use Database 2023, heating requirement per floor area by house age (Ontario residential Table 33)'),
    ]),
  };
}

/* ------------------------------------------------------------------ thermal imaging: the temperature difference */

function thermal(city: CalcCity, rawName: string): FigureBlock {
  const name = esc(rawName);
  const cl = climateOf(city);
  const diff = Math.round(21 - cl.janMean);
  const html = p(
    `An infrared scan needs at least 10°C between indoors and outdoors. The January average in ${name} is ${deg(cl.janMean)}, so a house kept at 21°C has about ${diff}°C across its walls on an ordinary January day, and at ${stationAt(city.eccc.station, city.eccc.km)} an average year has ${coldNights(cl.nights10, cl.nights20)} (ECCC 1981–2010 normals).`,
    'The colder the morning, the more clearly a missing batt or an air leak stands out, so book for the coldest stretch you can, early in the day, before the sun has warmed the walls.',
    `In July the average is ${deg(cl.julMean)}, within a few degrees of indoor temperature, so a summer scan rarely shows much.`,
  );
  return { id: 'scan-difference', after: 0, h2: `The temperature difference you can count on in ${rawName}`, html, sources: [NORMALS] };
}

/* ------------------------------------------------------------------ entry points */

const CITY_BLOCKS: Record<string, (city: CalcCity, name: string) => FigureBlock> = {
  'heat-loss-calculation': heatLoss,
  'energy-bill-analysis': bills,
  'carbon-monoxide-testing': carbonMonoxide,
  'mold-testing': mould,
  'blower-door-test': blowerDoor,
  'thermal-imaging': thermal,
};

/** The computed block for /services/<service>/<city>/, or null when the service has none. `name` is the page's own city name (plain text). */
export function cityFigures(service: string, citySlug: string, name: string): FigureBlock | null {
  const make = CITY_BLOCKS[service];
  const city = cityOf(citySlug);
  if (!make || !city) return null;
  return make(city, name);
}

/** The computed block for /areas/<area>/<service>/. */
export function areaFigures(service: string, area: { slug: string; inName: string; climate?: AreaClimate }): FigureBlock | null {
  return service === 'mold-testing' ? areaMould(area) : null;
}

/** Sources with the block's own added, without repeating a link the page already lists. */
export function withSources<T extends { href: string; label: string }>(page: T[], block: FigureBlock | null): { href: string; label: string }[] {
  if (!block) return page;
  const seen = new Set(page.map((s) => s.href));
  return [...page, ...block.sources.filter((s) => !seen.has(s.href))];
}
