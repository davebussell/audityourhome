/** Example data for the My Home preview shown before someone signs in. */
const iso = (offsetDays: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
};

const DAY = 86400000;
const iso8 = (t: number) => new Date(t).toISOString().slice(0, 10);
/** Made-up Ottawa-like daily temperatures, so the example needs no network. */
export function demoWeather(): Map<string, number> {
  const m = new Map<string, number>(), end = Math.floor(Date.now() / DAY) * DAY - DAY;
  for (let t = end - 1100 * DAY; t <= end; t += DAY) {
    const day = (t - Date.UTC(2024, 0, 20)) / DAY;
    m.set(iso8(t), 6.7 - 16.3 * Math.cos((2 * Math.PI * day) / 365.25) + 4 * Math.sin(day * 1.7) + 2.5 * Math.sin(day * 0.61));
  }
  return m;
}
/** Two years of made-up bills for the example house; heating drops 14% after the air sealing. */
function demoBills(done: string) {
  const w = demoWeather(), out: Record<string, unknown>[] = [], now = new Date();
  for (let i = 26; i >= 1; i--) {
    const s = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1), e = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i + 1, 0);
    let gas = 0, kwh = 0;
    for (let t = s; t <= e; t += DAY) { const T = w.get(iso8(t)) ?? 5; gas += 1.7 + 0.43 * (iso8(s) > done ? 0.86 : 1) * Math.max(0, 16 - T); kwh += 21 + 1.6 * Math.max(0, T - 18); }
    const jit = 1 + 0.02 * Math.sin(i * 2.3);
    out.push({ id: `bg${i}`, home_id: 'demo-home', fuel: 'gas', start_on: iso8(s), end_on: iso8(e), usage: Math.round(gas * jit), cost: Math.round(gas * 0.43 + 26) });
    out.push({ id: `be${i}`, home_id: 'demo-home', fuel: 'electricity', start_on: iso8(s), end_on: iso8(e), usage: Math.round(kwh * jit), cost: Math.round(kwh * 0.18 + 12) });
  }
  return out;
}
const demoRoom = (id: string, name: string, kind: string, level: number, x: number, y: number, w: number, d: number, issues: string[] = []) => ({ id, home_id: 'demo-home', name, kind, level, x, y, w, d, issues, windows: null, notes: '' });

export function demoData() {
  const sealed = iso(-240);
  const home = {
    id: 'demo-home', label: 'Our house', postal_code: 'K2B7J4', province: 'ON', city_slug: 'ottawa', city_name: 'Ottawa', area_sqft: 2300, occupants: 4,
    era: '1966-1980', home_type: 'detached', size_band: 'medium', heating: 'gas', heating_age: 'old',
    water_heater: 'gastank', cooling: 'central-old', windows: 'double-old', water_supply: 'municipal',
    prev_audit: 'recent', secondary: [], planner_query: '?postal=K2B7J4&age=1966-1980&htype=detached&size=medium&heat=gas&hage=old&wh=gastank&ac=central-old&win=double-old&prev=recent&done=1',
    notes: '',
  };
  return {
    demo: true,
    profile: { id: 'demo', email: 'you@example.com', full_name: 'Sam Example', phone: '', is_admin: false },
    homes: [home],
    audits: [
      { id: 'a1', home_id: 'demo-home', kind: 'energuide-pre', done_on: iso(-40), company: 'A registered energy advisor', result: 'EnerGuide rating 162 GJ/year', rating_gj: 162, radon_bq: null, file_ref: '', notes: 'Biggest leaks: attic hatch and rim joists.' },
      { id: 'a2', home_id: 'demo-home', kind: 'radon-test', done_on: iso(-400), company: 'Lab kit', result: '95 Bq/m³ (below the guideline)', rating_gj: null, radon_bq: 95, file_ref: '', notes: '' },
    ],
    needs: [
      { id: 'n1', home_id: 'demo-home', item_key: 'air-sealing', title: 'Air sealing', category: 'air-sealing', status: 'done', priority: 1, cost_low: 400, cost_high: 1500, saving_year: 160, rebate: '', notes: '', source: 'planner', done_on: sealed },
      { id: 'n2', home_id: 'demo-home', item_key: 'attic-insulation', title: 'Top up attic insulation to R-60', category: 'attic-insulation', status: 'quotes', priority: 2, cost_low: 1500, cost_high: 3500, saving_year: 210, rebate: 'Home Renovation Savings insulation rebate', notes: 'Two quotes booked.', source: 'planner', done_on: null },
      { id: 'n3', home_id: 'demo-home', item_key: 'heat-pump', title: 'Cold-climate heat pump', category: 'heat-pump', status: 'todo', priority: 3, cost_low: 9000, cost_high: 18000, saving_year: 120, rebate: 'Home Renovation Savings heat pump rebate', notes: '', source: 'planner', done_on: null },
      { id: 'n4', home_id: 'demo-home', item_key: 'water-heating', title: 'Heat pump water heater when the tank fails', category: 'water-heating', status: 'todo', priority: 4, cost_low: 3000, cost_high: 5000, saving_year: 180, rebate: '', notes: '', source: 'planner', done_on: null },
    ],
    reminders: [
      { id: 'r1', home_id: 'demo-home', title: 'Book the follow-up EnerGuide evaluation', due_on: iso(35), kind: 'post-evaluation', notes: 'Needed to claim the rebates.', done: false },
      { id: 'r2', home_id: 'demo-home', title: 'Send the attic insulation receipts', due_on: iso(70), kind: 'rebate-claim', notes: '', done: false },
    ],
    prefs: { program_updates: true, deadline_reminders: true, seasonal_checks: true, provinces: ['ON'], consent_at: iso(-40), unsubscribed_at: null },
    requests: [
      { id: 'm1', service: 'insulation', timeline: '1-3-months', status: 'matched', created_at: iso(-12), matched_company: 'A local insulation contractor', matched_contact: '613-555-0100', homeowner_note: 'They will call this week to book a site visit.', details: 'Attic top-up after our EnerGuide evaluation.', contact_pref: 'phone' },
    ],
    bills: demoBills(sealed),
    profiles: [] as Record<string, unknown>[],
    rooms: [
      demoRoom('dr1', 'Living room', 'living', 0, 0, 0, 20, 14, ['drafty']), demoRoom('dr2', 'Kitchen', 'kitchen', 0, 20, 0, 15, 14), demoRoom('dr3', 'Dining room', 'dining', 0, 0, 14, 14, 11), demoRoom('dr4', 'Hall and stairs', 'hall', 0, 14, 14, 9, 11), demoRoom('dr5', 'Office', 'office', 0, 23, 14, 12, 11, ['cold']),
      demoRoom('dr6', 'Main bedroom', 'bedroom', 1, 0, 0, 16, 13, ['cold']), demoRoom('dr7', 'Bedroom 2', 'bedroom', 1, 16, 0, 12, 13), demoRoom('dr8', 'Bathroom', 'bathroom', 1, 28, 0, 7, 9, ['condensation']), demoRoom('dr9', 'Rec room', 'living', -1, 0, 0, 22, 14, ['cold']), demoRoom('dr10', 'Furnace room', 'utility', -1, 22, 0, 13, 14),
    ],
    entries: [
      { id: 'e1', need_id: 'n1', kind: 'cost', amount: 1180, company: 'A local air-sealing crew', on_date: sealed, note: '' },
      { id: 'e2', need_id: 'n2', kind: 'quote', amount: 2650, company: '', on_date: iso(-9), note: 'Blown cellulose to R-60' },
      { id: 'e3', need_id: 'n2', kind: 'quote', amount: 3100, company: '', on_date: iso(-6), note: '' },
    ],
    updates: [] as { id?: string; slug?: string; title: string; summary: string; url?: string | null; published_at: string; provinces: string[] }[],
  };
}
