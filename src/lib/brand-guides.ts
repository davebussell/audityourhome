/**
 * Buyer's guides layered on a brand page (Canada first). One hand-researched file per brand in
 * src/data/heatpumps/guides/<slug>.json; a brand without a file keeps the plain brand page.
 * Every figure in a guide file comes from the sources it lists, read on its `checked` date.
 */
import nhpr from '../data/heatpumps/nhpr-brands.json';
import brandMap from '../../tools/heatpumps/brand-map.json';
import { type BrandStats, brandSlugs, statsFor, fmtCop, fmtPct, fmt1, fmtInt } from './heatpumps';

export interface GuideLine { name: string; models: string; type: string; sizes: string; coldClimate: boolean | null; holds: string; ratings: string }
export interface GuideCentralRow { size: string; outdoor: string; indoor: string; rated: number; at15: number; hspf2v: number; seer2: number }
export interface BrandGuide {
  slug: string;
  market: 'ca' | 'us';
  published: string;
  checked: string;
  title: string;
  /** page heading, when the brand record's name reads badly in one (families of brands) */
  h1?: string;
  /** how the guide's own sections name the brand, when the record's name lists brands not sold in that market */
  short?: string;
  /** verbs for `short`: a family of brands takes plural verbs */
  plural?: boolean;
  description: string;
  bottomLine: string;
  buyIf: string[];
  skipIf: string[];
  placing: { place: string; when: string }[];
  picks: { situation: string; alt: 'ductless' | 'ducted'; choices: { name: string; bestFor: string; why: string }[]; watch: string }[];
  howWeRank?: string[];
  lineup?: GuideLine[];
  lineupNote?: string;
  central?: { intro: string; rows: GuideCentralRow[]; source: { title: string; url: string }; notes: string[] };
  modelsNote?: string;
  rivals: string[];
  rivalsNote: string;
  costs?: { intro: string; rows: { system: string; range: string; source: string; url: string }[]; moves: string[] };
  warrantyNotes: string[];
  strengths: string[];
  watchouts: string[];
  decoder?: { intro: string; example: { code: string; parts: [string, string][] }; rows: [string, string][] };
  quoteChecks?: { t: string; d: string }[];
  faqs: { q: string; a: string }[];
  sources: { title: string; url: string }[];
}

const files = import.meta.glob('../data/heatpumps/guides/*.json', { eager: true }) as Record<string, { default: BrandGuide }>;
const GUIDES: Record<string, BrandGuide> = {};
for (const f of Object.values(files)) GUIDES[`${f.default.market}:${f.default.slug}`] = f.default;

export const guideFor = (market: 'ca' | 'us', slug: string): BrandGuide | null => GUIDES[`${market}:${slug}`] ?? null;
export const guideSlugs = (market: 'ca' | 'us'): string[] => Object.values(GUIDES).filter((g) => g.market === market).map((g) => g.slug);

/** NRCan's list of models eligible for the National Heat Pump Rebate: pairings per brand name, as its Brand Name filter showed them. */
export const NHPR_LIST_URL = (nhpr as any).source as string;
export const NHPR_READ = (nhpr as any).read as string;
const NHPR_BY_NAME = new Map<string, number>(((nhpr as any).brands as { name: string; pairings: number }[]).map((b) => [b.name.toLowerCase(), b.pairings]));
export function nhprPairings(names: string[]): { name: string; pairings: number }[] {
  return names.map((n) => ({ name: n, pairings: NHPR_BY_NAME.get(n.toLowerCase()) ?? 0 })).filter((x) => x.pairings > 0);
}

/** Ordinal words for a placing: 1st, 2nd, 3rd, 22nd. */
export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

export interface BrandRank { label: string; value: string; rank: number; of: number; tied: number; note: string }
/**
 * Where a brand stands among the brands with a page, on each certified measure (ENERGY STAR's list for that country).
 * A placing on one measure, never a blended score: rank 1 = the highest figure; `tied` counts the brands sharing it.
 */
export function brandRanks(market: 'ca' | 'us', slug: string): BrandRank[] {
  const slugs = brandSlugs(market);
  const me = statsFor(market, slug)!;
  const T = market === 'ca' ? '−15°C' : '5°F';
  const M: { label: string; get: (b: BrandStats) => number | null; fmt: (x: number) => string; note: string }[] = [
    { label: `Best single pairing, COP at ${T}`, get: (b) => b.bestCop5, fmt: fmtCop, note: 'the most efficient certified pairing in the cold' },
    { label: `Typical cold-climate pairing, COP at ${T}`, get: (b) => b.medianCop5Cold, fmt: fmtCop, note: 'the median across its cold-climate pairings' },
    { label: `Most heat held at ${T}`, get: (b) => b.bestRet5, fmt: (x) => (x >= 1.5 ? '150%+' : fmtPct(x)), note: 'best pairing, against its rated output' },
    { label: 'Best seasonal heating rating (HSPF2)', get: (b) => b.bestHspf2, fmt: fmt1, note: 'higher is cheaper to run over a winter' },
    { label: 'Best cooling rating (SEER2)', get: (b) => b.bestSeer2, fmt: fmt1, note: 'higher is cheaper to run over a summer' },
    { label: 'Cold-climate models to choose from', get: (b) => b.coldOutdoorModels, fmt: (x) => fmtInt(x, market), note: 'outdoor models that meet ENERGY STAR Cold Climate' },
  ];
  return M.flatMap((m) => {
    const v = m.get(me);
    if (v == null) return [];
    const all = slugs.map((s) => m.get(statsFor(market, s)!) ?? 0);
    return [{ label: m.label, value: m.fmt(v), rank: 1 + all.filter((x) => x > v).length, of: slugs.length, tied: all.filter((x) => x === v).length, note: m.note }];
  });
}

/** Used when a guide file does not set its own. */
export const DEFAULT_HOW_WE_RANK = [
  "Heat the unit still makes at −15°C, from the maker's own figures and from ENERGY STAR's certified pairings",
  'Certified efficiency in the cold and across the season (COP at −15°C, HSPF2)',
  "Warranty terms read on the maker's or distributor's Canadian statement, including what voids them",
  'What it costs installed, from published ranges',
  'Who is allowed to sell and install it',
];
export const DEFAULT_QUOTE_CHECKS = [
  { t: 'Both model numbers, in full', d: 'Outdoor and indoor. A series name on its own does not tell you whether you are getting the cold-climate version.' },
  { t: 'The AHRI number for that pairing', d: "Look it up in the AHRI Directory and on NRCan's list. Rebates are paid on the exact pairing, not on the brand." },
  { t: 'A heat loss calculation, not a rule of thumb', d: "Ask for the house's heat loss at your design temperature and the unit's output at that temperature, side by side." },
  { t: 'Backup heat and the switch-over setting', d: 'Which backup (an electric kit, baseboards or your furnace), and at what outdoor temperature it takes over.' },
  { t: 'Who registers the warranty, and by when', d: 'Get the registration deadline, the term in years and what it covers in writing.' },
  { t: 'Labour warranty', d: 'Ask how many years of labour the installer includes and what a service call costs after that.' },
  { t: 'Electrical scope', d: 'New circuits, breaker sizes, and whether your panel has room. This is the most common surprise extra.' },
  { t: 'Outdoor unit placement', d: 'Above the snow line, clear of roof run-off, and away from a bedroom window.' },
];

export const NHPR_PAGE = '/heat-pumps/rebate-eligible-brands/';
export const NHPR_TYPES = (nhpr as any).types as Record<string, number>;
const squash = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, '');
/** NRCan writes some names its own way; these point them at the brand page that covers them. */
const NHPR_ALIASES: Record<string, string> = { yorkbyjohnsoncontrols: 'york' };
const NAME_TO_SLUG = new Map<string, string>();
for (const [slug, page] of Object.entries((brandMap as any).pages as Record<string, { variants: Record<string, string> }>)) {
  for (const [k, v] of Object.entries(page.variants)) { NAME_TO_SLUG.set(squash(k), slug); NAME_TO_SLUG.set(squash(v), slug); }
}
/** Every brand name on NRCan's National Heat Pump Rebate list, with its pairing count and our guide when one covers it. */
export function nhprBrands(): { name: string; pairings: number; slug: string | null }[] {
  const have = new Set(brandSlugs('ca'));
  return ((nhpr as any).brands as { name: string; pairings: number }[]).map((b) => {
    const slug = NHPR_ALIASES[squash(b.name)] ?? NAME_TO_SLUG.get(squash(b.name)) ?? null;
    return { ...b, slug: slug && have.has(slug) ? slug : null };
  });
}
