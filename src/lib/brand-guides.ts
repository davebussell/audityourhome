/**
 * Buyer's guides layered on a brand page (Canada first). One hand-researched file per brand in
 * src/data/heatpumps/guides/<slug>.json; a brand without a file keeps the plain brand page.
 * Every figure in a guide file comes from the sources it lists, read on its `checked` date.
 */
import nhpr from '../data/heatpumps/nhpr-brands.json';

export interface GuideLine { name: string; models: string; type: string; sizes: string; coldClimate: boolean | null; holds: string; ratings: string }
export interface GuideCentralRow { size: string; outdoor: string; indoor: string; rated: number; at15: number; hspf2v: number; seer2: number }
export interface BrandGuide {
  slug: string;
  market: 'ca' | 'us';
  published: string;
  checked: string;
  title: string;
  description: string;
  bottomLine: string;
  buyIf: string[];
  skipIf: string[];
  chooser: { situation: string; pick: string; why: string; watch: string }[];
  lineup: GuideLine[];
  lineupNote: string;
  central?: { intro: string; rows: GuideCentralRow[]; source: { title: string; url: string }; notes: string[] };
  modelsNote?: string;
  rivals: string[];
  rivalsNote: string;
  costs: { intro: string; rows: { system: string; range: string; source: string; url: string }[]; moves: string[] };
  warrantyNotes: string[];
  strengths: string[];
  watchouts: string[];
  decoder: { intro: string; example: { code: string; parts: [string, string][] }; rows: [string, string][] };
  quoteChecks: { t: string; d: string }[];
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
