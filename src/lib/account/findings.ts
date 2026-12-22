/**
 * "What we'd do next": turns what an account holds into a short, ordered list. Pure and tested.
 * Every finding says what it rests on. Nothing here is an inspection: it points to the test or the trade that settles it.
 */
import { fuelInfo, place, PLAN_NAME, type Bench, type Fit, type HeatLoss, type PlanCost, type UsageProfile, type Checked, type Year } from './energy';

export interface Finding {
  id: string; title: string; why: string; basis: string; weight: number;
  link?: { href: string; label: string };
  add?: { title: string; category: string; item_key: string };
}
export interface RoomLike { name: string; kind: string; level: number; issues: string[]; w: number; d: number }
export interface FindingInput {
  home: Record<string, any> | null;
  audits: Record<string, any>[]; needs: Record<string, any>[]; rooms: RoomLike[];
  fits: { fit: Fit; year: Year | null; price: number | null }[];
  loss: HeatLoss | null; heatM2: number | null; bench: Bench | null; 
  plans: PlanCost[] | null; plansDays?: number; hourly: UsageProfile | null; elecPrice: number | null;
  verified: Checked[];
}
const dollars = (n: number) => `$${(Math.round(n / 10) * 10).toLocaleString('en-CA')}`;
const list = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
export const benchWhere = (b: Bench) => (b.where === 'area' ? `postal codes starting ${b.key}` : b.where === 'prov' ? 'your province' : 'Canada');

/** The saving in words: a year's figure only once a year of bills backs it. */
export const savedWords = (v: Checked['v'], unit: string) => (v.perYear !== null ? `That’s about ${Math.round(v.perYear).toLocaleString('en-CA')} ${unit} in an average year.` : `That’s about ${Math.round(v.saved).toLocaleString('en-CA')} ${unit} so far.`);

export function findings(x: FindingInput): Finding[] {
  const out: Finding[] = [];
  const has = (k: string) => x.needs.some((n) => n.category === k || n.item_key === k);
  const add = (f: Finding) => { if (f.add && has(f.add.category)) delete f.add; out.push(f); };
  const rooms = (i: string) => x.rooms.filter((r) => r.issues.includes(i));

  // health first: these outrank money
  const radon = x.audits.filter((a) => a.kind === 'radon-test' && a.radon_bq != null).sort((a, b) => String(b.done_on ?? '').localeCompare(String(a.done_on ?? '')))[0];
  if (radon && Number(radon.radon_bq) > 200) add({ id: 'radon-high', weight: 100, title: 'Fix the radon', why: `Your result, ${radon.radon_bq} Bq/m³, is over Health Canada’s guideline of 200. Do this before tightening the house: sealing air leaks can raise radon.`, basis: 'Your radon test', link: { href: '/tests/radon/', label: 'What a radon fix involves' }, add: { title: 'Radon mitigation', category: 'health', item_key: 'radon-mitigation' } });
  else if (!radon) add({ id: 'radon-none', weight: 38, title: 'Test for radon this winter', why: 'You have no radon result on file. A long-term test runs for at least 91 days in the heating season, so winter is the time to start one.', basis: 'Your records', link: { href: '/tests/radon/', label: 'How to test' } });
  const wet = [...new Set([...rooms('mould'), ...rooms('damp'), ...rooms('condensation')])];
  if (wet.length) add({ id: 'moisture', weight: rooms('mould').length ? 90 : 62, title: rooms('mould').length ? 'Find the water behind the mould' : 'Find where the moisture comes from', why: `You marked ${list(wet.map((r) => r.name))}. Fix the source of the water before you insulate or air-seal there, or the damp gets shut in.`, basis: 'Your house map', link: { href: '/learn/moisture-control/', label: 'Where moisture comes from' } });

  // the house against homes like it
  if (x.heatM2 && x.bench) {
    const v = x.heatM2, p = place(v, x.bench.heatM2), top = Object.entries(x.bench.loss).sort((a, b) => b[1] - a[1]);
    const NAMES: Record<string, string> = { air: 'air leaks', ceiling: 'the ceiling', walls: 'the walls', foundation: 'the foundation', windows: 'windows and doors' };
    if (p === 'high') add({ id: 'envelope', weight: 80, title: 'Your house needs more heat than most like it', why: `It takes about ${Math.round(v)} kWh of heat a year for each square metre of floor. The middle half of ${x.bench.homes.toLocaleString('en-CA')} similar homes in ${benchWhere(x.bench)} takes ${x.bench.heatM2[0]} to ${x.bench.heatM2[2]}. In those homes the biggest losses are ${NAMES[top[0][0]]} (${top[0][1]}%) and ${NAMES[top[1][0]]} (${top[1][1]}%). An energy audit with a blower door test shows which it is in yours.`, basis: 'Your bills and NRCan’s evaluations', link: { href: '/find/', label: 'Find an energy advisor' } });
    else if (p === 'low') add({ id: 'envelope-good', weight: 12, title: 'Your house needs less heat than most like it', why: `It takes about ${Math.round(v)} kWh of heat a year for each square metre of floor; the middle half of similar homes in ${benchWhere(x.bench)} takes ${x.bench.heatM2[0]} to ${x.bench.heatM2[2]}. That could be a tight house or a thrifty thermostat. Either way big insulation jobs will save you less than they save most people, so ask for a savings estimate before you buy one.`, basis: 'Your bills and NRCan’s evaluations' });
  }
  const oldHeat = x.home?.heating_age === 'old' && ['gas', 'gasboiler', 'oil', 'propane'].includes(x.home?.heating);
  if (x.loss) add({ id: 'sizing', weight: oldHeat ? 66 : 30, title: 'Know your size before anyone quotes a furnace or heat pump', why: `On a ${Math.round(x.loss.designT)}°C day your heating averages about ${Math.round(x.loss.btuh / 1000)},000 BTU/h, going by your bills. A proper CSA F280 calculation comes out higher, because it leaves out sun, people and appliances. But if a quote is for more than two and a half times your figure, ask to see that calculation before you sign.`, basis: 'Your bills', link: { href: '/heat-pumps/buying-guide/', label: 'How sizing works' } });

  // comfort, from the map
  const cold = [...new Set([...rooms('cold'), ...rooms('drafty')])];
  if (cold.length) {
    const topLevel = Math.max(...x.rooms.map((r) => r.level)), up = cold.filter((r) => r.level === topLevel && topLevel > 0), down = cold.filter((r) => r.level < 0);
    if (rooms('drafty').length) add({ id: 'air-seal', weight: 70, title: `Seal the air leaks${rooms('drafty').length < 4 ? `: ${list(rooms('drafty').map((r) => r.name))}` : ''}`, why: `You marked ${rooms('drafty').length === 1 ? 'one room' : `${rooms('drafty').length} rooms`} drafty. Sealing is usually the cheapest work on the list, and it goes before insulation because insulation doesn’t stop moving air.`, basis: 'Your house map', link: { href: '/learn/air-sealing/', label: 'Where houses leak' }, add: { title: 'Air sealing', category: 'air-sealing', item_key: 'air-sealing' } });
    if (up.length) add({ id: 'attic', weight: 64, title: 'Look in the attic', why: `${list(up.map((r) => r.name))} on the top floor ${up.length === 1 ? 'is' : 'are'} cold or drafty. Measure how deep the insulation is and check the hatch, before you blame the furnace.`, basis: 'Your house map', link: { href: '/learn/roofs-attics/', label: 'What to look for' }, add: { title: 'Check and top up the attic insulation', category: 'attic-insulation', item_key: 'attic-insulation' } });
    if (down.length) add({ id: 'basement', weight: 58, title: 'Check the basement walls and rim joists', why: `${list(down.map((r) => r.name))} ${down.length === 1 ? 'is' : 'are'} cold. Bare foundation walls and the ledge where the floor meets them are the usual reasons.`, basis: 'Your house map', link: { href: '/learn/foundations-basements/', label: 'Basement insulation' }, add: { title: 'Insulate the basement walls and rim joists', category: 'basement-insulation', item_key: 'basement-insulation' } });
  }
  if (rooms('stuffy').length) add({ id: 'vent', weight: 42, title: 'Check the ventilation', why: `You marked ${list(rooms('stuffy').map((r) => r.name))} stuffy. Test that the fans really move air outside before you make the house any tighter.`, basis: 'Your house map', link: { href: '/learn/ventilation/', label: 'How to test a fan' } });
  if (rooms('hot').length) add({ id: 'hot', weight: 34, title: 'Shade and seal before you buy more cooling', why: `${list(rooms('hot').map((r) => r.name))} ${rooms('hot').length === 1 ? 'gets' : 'get'} too hot. Shade on the window, attic insulation above and balanced ducts often fix one hot room for less than a bigger air conditioner.`, basis: 'Your house map', link: { href: '/learn/air-conditioning/', label: 'Fixing hot rooms' } });

  // money, from the meter
  if (x.plans && x.plans.length > 1) {
    const [a, b] = x.plans, worst = x.plans[x.plans.length - 1], short = (x.plansDays ?? 0) < 330;
    add({ id: 'plan', weight: worst.perYear - a.perYear > 60 ? 60 : 18, title: worst.perYear - a.perYear > 25 ? `${PLAN_NAME[a.plan]} is your cheapest electricity plan` : 'Your electricity plan hardly matters', why: `With your own hours of use, a year costs about ${dollars(a.perYear)} on ${PLAN_NAME[a.plan]}, ${dollars(b.perYear)} on ${PLAN_NAME[b.plan]} and ${dollars(worst.perYear)} on ${PLAN_NAME[worst.plan]}, before delivery. Switching is free: ask your utility.${short ? ' You’ve added less than a year, so the other season could change this.' : ''}`, basis: 'Your hourly data' });
  }
  if (x.hourly && x.elecPrice && x.hourly.always >= 0.2) {
    const yr = x.hourly.always * 8766;
    add({ id: 'always-on', weight: x.hourly.always >= 0.4 ? 56 : 28, title: 'Hunt down what never switches off', why: `Even in your quietest hours the house draws about ${Math.round(x.hourly.always * 1000)} watts. That adds up to ${Math.round(yr / 10) * 10} kWh, about ${dollars(yr * x.elecPrice)} a year. Some of it is your fridge; old freezers, dehumidifiers, pumps and set-top boxes are the usual rest.`, basis: 'Your hourly data', link: { href: '/calculators/appliance-energy/', label: 'What each appliance costs' } });
  }
  for (const { v, titles, unit } of x.verified) {
    const title = list(titles.map((t, i) => (i ? t.charAt(0).toLowerCase() + t.slice(1) : t))), many = titles.length > 1;
    if (v.clear && v.pct > 0) add({ id: `ok-${title}`, weight: 50, title: `${title}: ${many ? 'they’re' : 'it’s'} working`, why: `Since you finished, you’ve used ${Math.round(v.pct)}% less than your old pattern would have in the same weather (give or take ${Math.round(v.plusMinus)} points). ${savedWords(v, unit)}${many ? ' They were done too close together to tell apart.' : ''}`, basis: `${v.bills} bills since the work` });
    else if (v.clear) add({ id: `up-${title}`, weight: 76, title: `${title}: use went up, not down`, why: `You’ve used ${Math.round(-v.pct)}% more than your old pattern would have in the same weather. More people at home, a new appliance or a changed thermostat can do that. If nothing changed, ask whoever did the work to check it.`, basis: `${v.bills} bills since the work` });
  }

  // what's missing
  if (!x.fits.length) add({ id: 'bills', weight: 48, title: 'Add a year of bills', why: 'Twelve months of gas or electricity bills show how much goes to heating, how leaky the house is for its size, and later whether an upgrade worked.', basis: 'Your account', link: { href: '#energy', label: 'Add bills' } });
  if (!x.rooms.length) add({ id: 'map', weight: 44, title: 'Map your house', why: 'Draw the rooms and mark the cold, drafty and damp ones. It takes about ten minutes, and it tells an advisor where to look first.', basis: 'Your account', link: { href: '#map', label: 'Start the map' } });
  return out.sort((a, b) => b.weight - a.weight);
}
export { fuelInfo };
