// After `astro build` and tools/glossary/link.mjs: split dist/ into the three published sites.
//
//   dist/ca/**  →  dist-ca/   audityourhome.ca      (Canada)
//   dist/us/**  →  dist-us/   audityourhome.com     (United States)
//   dist/bu/**  →  dist-bu/   audityourbuilding.com (commercial and multi-unit buildings, Canada; since 2026-11-04)
//
// Each site gets the shared assets (everything in dist/ outside ca/, us/ and bu/; the building site gets only the
// ones its own pages use), its pages at the root, its own sitemap.xml (+ sitemap-index.xml), robots.txt, 404.html,
// favicon.ico and apple-touch-icon.png (since 2026-12-15, from tools/icons/), /llms.txt (since 2026-12-15: the Canadian one
// from the program data and its built pages, the US and building ones from their built pages), and the Netlify _redirects
// file. The two home sites also get cross-domain hreflang links between twin pages. The US site's rules also send visitors from Canada to the
// Canadian twin of a page (unless they chose the US site: ayh_site cookie, set by /switch/), send the
// old Canadian addresses on audityourhome.com to audityourhome.ca, and redirect audityourhouse.com.
// The Canadian site never redirects by country: Googlebot crawls from the US and would never see it.
// The commercial and multi-unit pages that used to be on the two home sites moved to audityourbuilding.com on 2026-11-04:
// their old addresses (MOVED_TO_BU below) 301 straight to the new site from both domains, ahead of the wildcard rules.
// Links in the source are already written in root form, so no HTML rewriting happens here.
// Usage: node tools/country/postbuild.mjs [distDir]
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, mkdirSync, rmSync, cpSync } from 'node:fs';
import { join, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = process.argv[2] ? join(process.cwd(), process.argv[2]) : join(ROOT, 'dist');
const COUNTRIES = ['ca', 'us'];
/** Every site the build publishes: the two home sites (by country) and the building site. */
const SITE_KEYS = ['ca', 'us', 'bu'];
const SITES = {
  ca: { url: 'https://audityourhome.ca', name: 'AuditYourHome', locale: 'en-CA', netlify: 'audityourhome-ca', out: join(ROOT, 'dist-ca') },
  us: { url: 'https://audityourhome.com', name: 'AuditYourHome', locale: 'en-US', netlify: 'audityourhome', out: join(ROOT, 'dist-us') },
  bu: { url: 'https://audityourbuilding.com', name: 'AuditYourBuilding', locale: 'en-CA', netlify: 'audityourbuilding', out: join(ROOT, 'dist-bu') },
};
/** Files in public/ that belong to some sites only (the others don't get them). Anything not listed goes to every site that uses it. */
const ONLY_FOR = {
  'favicon-building.svg': ['bu'],
  'og-default-building.png': ['bu'],
  'favicon.svg': ['ca', 'us'],
  'og-default.png': ['ca', 'us'],
  'og-default-us.png': ['ca', 'us'],
  'switch': ['ca', 'us'],
  'geo': ['ca', 'us'],
  'gl.js': ['ca', 'us'],
  '33f67d1ce743b218572dfce6d7fc2b49.txt': ['ca', 'us'],
};
/**
 * Addresses that moved to audityourbuilding.com on 2026-11-04 (the commercial and multi-unit content). Each is
 * [old path in root form, new path on the building site, whether everything under it moves too]. Both home sites
 * redirect them, with and without the old /ca prefix, before any wildcard rule, so no visitor takes two hops.
 */
const MOVED_TO_BU = [
  ['/services/commercial-energy-audit', '/commercial-energy-audit/', true],
  ['/articles/commercial-energy-audits-ontario', '/articles/commercial-energy-audits-ontario/', false],
  ['/articles/energy-audits-multi-unit-buildings', '/articles/energy-audits-multi-unit-buildings/', false],
  ['/articles/energy-audit-services-toronto', '/articles/energy-audit-services-toronto/', false],
];
const movedToBuildingRules = () =>
  MOVED_TO_BU.flatMap(([from, to, everything]) =>
    ['', '/ca'].flatMap((prefix) => [
      `${prefix}${from}  ${SITES.bu.url}${to}  301!`,
      ...(everything ? [`${prefix}${from}/*  ${SITES.bu.url}${to}:splat  301!`] : []),
    ]),
  );
/** Spare domain that redirects to the US site (a domain alias of the audityourhome Netlify site). */
const SPARE_DOMAINS = ['audityourhouse.com', 'www.audityourhouse.com'];
const CHOICE_COOKIE = 'ayh_site';
const other = (c) => (c === 'ca' ? 'us' : 'ca');
/** Each site's icons, rendered from its SVG by tools/icons/make-icons.py (Netlify's build has no SVG renderer). */
const ICON_SET = { ca: 'home', us: 'home', bu: 'building' };
const ICON_FILES = [
  ['favicon.ico', 'favicon.ico'],
  ['apple-touch-icon.png', 'apple-touch-icon.png'],
  ['apple-touch-icon.png', 'apple-touch-icon-precomposed.png'],
];

// A Netlify build knows which site it is building (SITE_NAME); netlify.toml / netlify.ca.toml say which
// one they are for (AYH_SITE). Refuse to build the wrong site's config into a site.
if (process.env.AYH_SITE && process.env.SITE_NAME) {
  const want = SITES[process.env.AYH_SITE]?.netlify;
  if (want && want !== process.env.SITE_NAME) {
    console.error(`postbuild: AYH_SITE=${process.env.AYH_SITE} expects the Netlify site "${want}" but this build is for "${process.env.SITE_NAME}". Use the other netlify toml.`);
    process.exit(1);
  }
}

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === '_astro' || name === 'og') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name === 'index.html') out.push(p);
  }
  return out;
}
const noindex = (html) => /<meta name="robots" content="noindex/.test(html);

// ---------------------------------------------------------------- what the unified build holds
/** indexable page paths per country, in root form: { ca: Set('/', '/tests/', ...), us: Set(...) }; `all` includes noindex pages */
const indexable = { ca: new Set(), us: new Set(), bu: new Set() };
const all = { ca: new Set(), us: new Set(), bu: new Set() };
for (const c of SITE_KEYS) {
  for (const file of walk(join(DIST, c))) {
    const rel = file.slice(join(DIST, c).length).replace(/\\/g, '/').replace(/index\.html$/, '') || '/';
    all[c].add(rel);
    if (!noindex(readFileSync(file, 'utf8'))) indexable[c].add(rel);
  }
}
/** Pages both sites have (the geo rules and hreflang use these). */
const twins = [...indexable.ca].filter((p) => indexable.us.has(p)).sort();
/**
 * Canadian pages with no US counterpart: their old audityourhome.com addresses (the site was Canadian at
 * the root until 2026-10-12, then under /ca/) must 301 to audityourhome.ca. Whole sections the US site
 * doesn't have get one wildcard rule; mixed sections get a rule per page.
 */
const section = (p) => p.split('/')[1] || '';
const usSections = new Set([...all.us].map(section));
const caOnlySections = [...new Set([...all.ca].map(section))].filter((s) => s && !usSections.has(s)).sort();
const caOnlyPages = [...all.ca].filter((p) => !all.us.has(p) && !caOnlySections.includes(section(p)) && p !== '/404/').sort();
// public/switch/index.html is a shared static page, not an Astro page; it belongs to both sites.
const stray = walk(DIST).filter((f) => !SITE_KEYS.some((c) => f.startsWith(join(DIST, c) + sep)) && f !== join(DIST, 'switch', 'index.html'));
if (stray.length) {
  console.error(`postbuild: ${stray.length} page(s) outside src/pages/ca, src/pages/us and src/pages/bu have no site to go to:\n  ${stray.map((f) => f.slice(DIST.length)).join('\n  ')}`);
  process.exitCode = 1;
}

// ---------------------------------------------------------------- shared assets
/** Files the building site's pages use: /_astro/* and /og/* (followed through the CSS and JS that reference each other), plus its own root files. */
function assetsUsedBy(dir) {
  const used = new Set();
  const queue = [];
  const note = (rel) => {
    rel = rel.replace(/[?#].*$/, '');
    if (!used.has(rel)) { used.add(rel); queue.push(rel); }
  };
  const RE_ABS = /\/(?:_astro|og)\/[A-Za-z0-9_.\-]+/g;
  for (const file of walk(dir)) for (const m of readFileSync(file, 'utf8').matchAll(RE_ABS)) note(m[0]);
  // CSS and JS files name other files in /_astro/ either by absolute path or relative to themselves
  const RE_REL = /["'(](?:\.\/|\/_astro\/)([A-Za-z0-9_.\-]+\.(?:js|css|woff2?|png|jpe?g|avif|webp|svg|gif))["')]/g;
  while (queue.length) {
    const rel = queue.pop();
    if (!/\.(?:js|css)$/.test(rel)) continue;
    const abs = join(DIST, rel);
    if (!existsSync(abs)) continue;
    for (const m of readFileSync(abs, 'utf8').matchAll(RE_REL)) note(`/_astro/${m[1]}`);
  }
  return used;
}
const wantsFile = (name, key) => !ONLY_FOR[name] || ONLY_FOR[name].includes(key);
/** Assets (photos, social cards, styles) that the building site's pages use and no page of the two home sites does: left out of dist-ca and dist-us. */
const homeUsed = new Set([...assetsUsedBy(join(DIST, 'ca')), ...assetsUsedBy(join(DIST, 'us'))]);
const buildingOnly = new Set([...assetsUsedBy(join(DIST, 'bu'))].filter((rel) => !homeUsed.has(rel)));
const toRel = (abs) => abs.slice(DIST.length).split(sep).join('/');

// ---------------------------------------------------------------- llms.txt (audityourhome.ca)
/**
 * /llms.txt for the Canadian site (https://llmstxt.org/): one line per page that answers the questions people ask
 * assistants about audits and rebates in Canada. Nothing is typed by hand: program names, statuses and check dates come
 * from src/data/programs.json, page titles and descriptions from the built pages, and the city counts from the pages the
 * build produced. A page that isn't built or is noindex is left out.
 * House rules (as for the US and building files below): no em dashes, every link line says what the page covers, and no
 * count that the linked page doesn't print. Program lines carry their status and check date instead of the page's meta
 * description, because some of those descriptions still name an older check date than the record's lastVerified.
 */
function llmsTxtCa() {
  const c = 'ca';
  const site = SITES[c];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const longDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };
  const has = (p) => indexable[c].has(p);
  /** A program page's status at the end of its title ("… how to apply — active — limits apply"), as src/pages/ca/programs/[slug].astro writes it. */
  const STATUS_TAIL = /\s+—\s+(active\s+—\s+limits apply|announced\s+—\s+not open yet|paused: not taking new applications|active|closed)$/;
  /** A title or description without em dashes: a program's status tail goes in brackets ("how to apply (active, limits apply)"),
   *  a French page takes " : " as the site's French titles write it, and the rest goes through noEmDash(). */
  const plain = (p, s) => {
    const t = s.replace(STATUS_TAIL, (_, st) => ` (${st.replace(/\s+—\s+/g, ', ')})`);
    return p.startsWith('/fr/') ? t.replace(/\s*—\s*/g, ' : ') : noEmDash(t);
  };
  /** What the page says it covers: its meta description, or its lede paragraph when the description uses a stock phrase. */
  const describe = (p, meta) => {
    const lede = (meta.html.match(/<p class="lede[^"]*"[^>]*>([\s\S]*?)<\/p>/) || [])[1];
    const options = [meta.description, lede ? decodeHtml(lede.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim() : ''];
    const d = options.find((s) => s && !STOCK_PHRASES.test(s));
    return d ? plain(p, d) : '';
  };
  /** "- [title](url): extra. description", or null when the page isn't built or is noindex. */
  const link = (p, { extra = '', described = true } = {}) => {
    if (!has(p)) return null;
    const meta = pageMeta(c, p);
    if (!meta) return null;
    const tail = [extra, described ? describe(p, meta) : ''].filter(Boolean).join('. ');
    return `- [${plain(p, meta.title || p)}](${site.url}${p})${tail ? `: ${tail}` : ''}`;
  };
  const under = (prefix) => [...indexable.ca].filter((p) => p.startsWith(prefix) && p !== prefix).sort();

  const programs = JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'programs.json'), 'utf8'));
  const STATUS = { active: 'Open', 'active-limited': 'Open, limits apply', announced: 'Announced, not open yet', paused: 'Paused', closed: 'Closed' };
  const ORDER = ['active', 'active-limited', 'announced', 'paused', 'closed'];
  const shown = programs.filter((p) => has(`/programs/${p.slug}/`)).sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const dates = programs.map((p) => p.lastVerified).filter(Boolean).sort();
  const [first, last] = [dates[0], dates[dates.length - 1]];
  const range = first === last ? `on ${longDate(first)}`
    : first.slice(0, 4) === last.slice(0, 4) ? `between ${longDate(first).replace(/, \d{4}$/, '')} and ${longDate(last)}`
    : `between ${longDate(first)} and ${longDate(last)}`;

  const calcHubs = under('/calculators/').filter((p) => /^\/calculators\/[^/]+\/$/.test(p));
  const cityCount = (hub) => under(hub).filter((p) => p.split('/').length === 5).length;
  const cities = under('/cities/').filter((p) => /^\/cities\/[^/]+\/$/.test(p));

  const lines = [
    '# AuditYourHome (Canada)',
    '',
    '> The plain-language guide to home energy audits and rebates in Canada: what an EnerGuide evaluation is and costs, how to find an NRCan-registered energy advisor, and which rebate programs are open in each province, each checked against its official page.',
    '',
    `Program facts were checked against official pages ${range}; each program page shows its own date, status and sources. US homes: https://audityourhome.com/. Commercial and multi-unit buildings: https://audityourbuilding.com/.`,
    '',
    '## Rebates and programs',
    '',
    link('/programs/'),
    ...shown.map((p) => link(`/programs/${p.slug}/`, { extra: `${STATUS[p.status] ?? p.status}, checked ${longDate(p.lastVerified)}`, described: false })),
    link('/updates/'),
    '',
    '## Heat pumps',
    '',
    link('/articles/heat-pump-rebates-canada/'),
    link('/heat-pumps/rebate-eligible-brands/'),
    link('/heat-pumps/buying-guide/'),
    link('/heat-pumps/picks/'),
    link('/heat-pumps/vs-gas-furnace/'),
    link('/heat-pumps/brands/'),
    '',
    '## Buying guides',
    '',
    link('/buying-guides/'),
    ...under('/buying-guides/').filter((p) => p.split('/').length === 4).map((p) => link(p)),
    '',
    '## Calculators',
    '',
    link('/calculators/'),
    ...calcHubs.map((p) => link(p, { extra: cityCount(p) ? `${cityCount(p)} city pages` : '' })),
    '',
    '## Places',
    '',
    link('/provinces/'),
    link('/cities/', { extra: cities.length ? `${cities.length} cities` : '' }),
    '',
    '## Getting an audit',
    '',
    link('/plan/'),
    link('/find/'),
    link('/how-it-works/'),
    '',
    '## En français',
    '',
    link('/fr/'),
    link('/fr/programmes/'),
    '',
  ];
  return finishLlms(lines);
}

/** Drop the lines for pages that weren't built (null), and any section left with no lines; LF endings, one final newline. */
function finishLlms(lines) {
  const kept = lines.filter((l) => l !== null);
  const out = [];
  for (let i = 0; i < kept.length; i++) {
    if (kept[i].startsWith('## ')) {
      let j = i + 1;
      while (j < kept.length && kept[j] === '') j++;
      if (j >= kept.length || kept[j].startsWith('## ')) { i = j - 1; continue; }
    }
    out.push(kept[i]);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

// ---------------------------------------------------------------- llms.txt (audityourhome.com, audityourbuilding.com)
/**
 * /llms.txt for the US site and the building site (added 2026-12-15, same idea as the Canadian one above): each line is a
 * page's own title (link text) and meta description (what it answers), read from the built page, so nothing is typed by
 * hand but the section names (the sites' own menu labels) and the sibling-site line. A page that isn't built or is noindex
 * is left out. The house rules for these files: no em dashes (a title's " — " becomes ": " or ", "), and a description
 * that uses a stock phrase is left off its line rather than repeated.
 */
const decodeHtml = (s) =>
  s.replace(/&quot;/g, '"').replace(/&#0?39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
/** Stock phrases, with their common word forms ("unlocks"); "elevated" is left alone, since "elevated radon" is ordinary here. */
const STOCK_PHRASES = /\b(seamless(?:ly)?|unlock(?:s|ed|ing)?|empower(?:s|ed|ing)?|elevate|leverag(?:e|es|ed|ing)|robust|cutting-edge|one-stop|comprehensive|in today['’]s)\b/i;
/** " — " in a title reads as a colon the first time (a comma before "and"/"or", or once a colon is there), a comma after that. */
const noEmDash = (s) => {
  let out = s.replace(/\s*—\s*(?=(?:and|or|but|plus|with)\b)/g, ', ');
  while (out.includes('—')) out = out.replace(/\s*—\s*/, out.includes(':') ? ', ' : ': ');
  return out;
};
/** A built page's title (without the brand), meta description and robots flag, or null when it isn't built. */
function pageMeta(c, p) {
  const f = join(DIST, c, p, 'index.html');
  if (!existsSync(f)) return null;
  const html = readFileSync(f, 'utf8');
  const pick = (re) => { const m = html.match(re); return m ? decodeHtml(m[1]).replace(/\s+/g, ' ').trim() : ''; };
  return {
    title: pick(/<title>([^<]*)<\/title>/).replace(/\s*\|\s*Audit(?:YourHome|YourBuilding)\s*$/, ''),
    description: pick(/<meta name="description" content="([^"]*)"/),
    html,
  };
}
/** One llms.txt line for a page of site `c`: "- [title](url): description", or null when the page isn't built or is noindex. */
function llmsLine(c, p, { extra = '', describe = true } = {}) {
  if (!indexable[c].has(p)) return null;
  const meta = pageMeta(c, p);
  if (!meta) return null;
  const desc = describe && meta.description && !STOCK_PHRASES.test(meta.description) ? noEmDash(meta.description) : '';
  const tail = [extra, desc].filter(Boolean).join('. ');
  return `- [${noEmDash(meta.title || p)}](${SITES[c].url}${p})${tail ? `: ${tail}` : ''}`;
}
const lcFirst = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

function llmsTxtUs() {
  const c = 'us';
  const site = SITES[c];
  const line = (p, o) => llmsLine(c, p, o);
  const home = pageMeta(c, '/');
  const tests = [...indexable.us].filter((p) => /^\/tests\/[^/]+\/$/.test(p) && p !== '/tests/screener/').sort();
  const guides = [...indexable.us].filter((p) => /^\/buying-guides\/[^/]+\/$/.test(p)).sort();
  const email = (home?.html.match(/href="mailto:([^"?]+@audityourhome\.com)"/) || [])[1];

  const lines = [
    '# AuditYourHome (United States)',
    '',
    home?.description ? `> AuditYourHome for the United States: ${lcFirst(noEmDash(home.description))}` : null,
    '',
    ['Canadian homes: https://audityourhome.ca/.', email ? `Contact: ${email}.` : null].filter(Boolean).join(' '),
    '',
    '## Rebates & programs',
    '',
    line('/programs/'),
    line('/programs/states/'),
    line('/programs/home-energy-rebates/'),
    line('/programs/federal-tax-credits/'),
    line('/programs/weatherization-assistance-program/'),
    line('/programs/home-energy-score/'),
    '',
    '## Cities',
    '',
    line('/cities/'),
    line('/cost/'),
    '',
    '## Find an auditor',
    '',
    line('/find/'),
    line('/how-it-works/'),
    line('/plan/'),
    '',
    '## Test your home',
    '',
    line('/tests/'),
    line('/tests/screener/'),
    ...tests.map((p) => line(p)),
    '',
    '## Heat pumps',
    '',
    line('/heat-pumps/'),
    line('/heat-pumps/buying-guide/'),
    line('/heat-pumps/picks/'),
    line('/heat-pumps/vs-gas-furnace/'),
    line('/heat-pumps/brands/'),
    line('/heat-pumps/geothermal/'),
    line('/heat-pumps/how-we-pick/'),
    '',
    '## Guides',
    '',
    line('/buying-guides/'),
    ...guides.map((p) => line(p)),
    '',
    '## Optional',
    '',
    line('/issues/'),
    line('/glossary/'),
    line('/products/'),
    line('/about/'),
    `- [Sitemap](${site.url}/sitemap.xml): every public page`,
    '',
  ];
  return finishLlms(lines);
}

function llmsTxtBu() {
  const c = 'bu';
  const site = SITES[c];
  const line = (p, o) => llmsLine(c, p, o);
  const home = pageMeta(c, '/');
  // the site describes itself in its WebSite markup (BUILDING.description in src/config/building.ts)
  let about = '';
  for (const m of home?.html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g) ?? []) {
    try {
      const data = JSON.parse(m[1]);
      const items = Array.isArray(data) ? data : data['@graph'] ?? [data];
      about ||= items.find((it) => it['@type'] === 'WebSite')?.description ?? '';
    } catch { /* not ours to judge here */ }
  }
  // the city pages the home page features, in its order
  const featured = [...new Set([...(home?.html ?? '').matchAll(/href="(\/commercial-energy-audit\/[a-z0-9-]+\/)"/g)].map((m) => m[1]))];
  const articles = [...indexable.bu].filter((p) => /^\/articles\/[^/]+\/$/.test(p)).sort();
  const checked = (pageMeta(c, '/reporting-rules/')?.description.match(/Checked ([A-Z][a-z]+ \d{1,2}, \d{4})/) || [])[1];

  const lines = [
    '# AuditYourBuilding',
    '',
    about ? `> ${noEmDash(about)}` : home?.description ? `> ${noEmDash(home.description)}` : null,
    '',
    [
      checked ? `The reporting rules and incentives were checked on ${checked}, each with its official page.` : null,
      'A house or a single condo unit: https://audityourhome.ca/ (Canada) or https://audityourhome.com/ (United States).',
      indexable.bu.has('/request/') ? `To ask for an introduction to one engineering firm or energy consultant: ${site.url}/request/.` : null,
    ].filter(Boolean).join(' '),
    '',
    '## Commercial audits',
    '',
    line('/commercial-energy-audit/'),
    ...featured.map((p) => line(p)),
    '',
    '## Audit levels',
    '',
    line('/audit-levels/'),
    line('/apartments-condos/'),
    line('/commercial-hvac/'),
    '',
    '## Reporting rules and incentives',
    '',
    line('/reporting-rules/'),
    line('/incentives/'),
    '',
    '## Articles',
    '',
    line('/articles/'),
    ...articles.map((p) => line(p)),
    '',
    '## Getting an audit',
    '',
    line('/how-it-works/'),
    line('/request/'),
    '',
    '## Optional',
    '',
    line('/about/'),
    `- [Sitemap](${site.url}/sitemap.xml): every public page`,
    '',
  ];
  return finishLlms(lines);
}

// ---------------------------------------------------------------- build each site
const summary = [];
for (const c of SITE_KEYS) {
  const site = SITES[c];
  const out = site.out;
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });

  // shared assets, then this site's pages at the root
  if (c === 'bu') {
    // the building site is small: carry over only the assets its own pages use, plus its root files
    for (const rel of assetsUsedBy(join(DIST, c))) {
      const from = join(DIST, rel);
      if (!existsSync(from)) { console.error(`postbuild: bu pages use ${rel}, which the build did not produce`); process.exitCode = 1; continue; }
      mkdirSync(dirname(join(out, rel)), { recursive: true });
      cpSync(from, join(out, rel));
    }
    for (const name of readdirSync(DIST)) {
      if (SITE_KEYS.includes(name) || name === '_astro' || name === 'og' || !ONLY_FOR[name] || !wantsFile(name, c)) continue;
      cpSync(join(DIST, name), join(out, name), { recursive: true });
    }
  } else {
    for (const name of readdirSync(DIST)) {
      if (SITE_KEYS.includes(name) || !wantsFile(name, c)) continue;
      cpSync(join(DIST, name), join(out, name), { recursive: true, filter: (src) => !buildingOnly.has(toRel(src)) });
    }
  }
  cpSync(join(DIST, c), out, { recursive: true });

  // favicon.ico and the apple-touch icons at the root: browsers and Edge's new-tab page ask for them whether or not a page links them
  for (const [from, to] of ICON_FILES) {
    const src = join(ROOT, 'tools', 'icons', ICON_SET[c], from);
    if (!existsSync(src)) { console.error(`postbuild: missing ${src.slice(ROOT.length + 1)} (run python3 tools/icons/make-icons.py)`); process.exitCode = 1; continue; }
    cpSync(src, join(out, to));
  }

  // hreflang between the home sites' twins (both carry both links), stripping the English links the build left.
  // The layout's own fr-CA/en-CA pair (a French page under /fr/ and its English twin, Canadian site only) is kept:
  // a French page keeps both as emitted; an English twin keeps fr-CA and gets its en-* links back here, so a page
  // with a US twin ends up with fr-CA + en-CA + en-US and a Canada-only one with fr-CA + en-CA.
  let linked = 0;
  if (COUNTRIES.includes(c)) {
    for (const file of walk(out)) {
      const rel = file.slice(out.length).replace(/\\/g, '/').replace(/index\.html$/, '') || '/';
      let html = readFileSync(file, 'utf8');
      const before = html;
      const isFrench = c === 'ca' && rel.startsWith('/fr/');
      if (!isFrench) {
        html = html.replace(/<link rel="alternate" hreflang="en-[A-Z]{2}" href="[^"]+">/g, '');
        const hasFrench = html.includes('hreflang="fr-CA"');
        if (!noindex(html) && indexable[c].has(rel) && indexable[other(c)].has(rel)) {
          let tags = COUNTRIES.map((k) => `<link rel="alternate" hreflang="${SITES[k].locale}" href="${SITES[k].url}${rel}">`).join('');
          // A US page whose Canadian twin has a French version lists that fr-CA link too, so the three pages
          // name the same set (hreflang must be reciprocal; the US home lacked fr-CA until 2026-12-03).
          if (c !== 'ca') {
            const twin = join(DIST, 'ca', rel.endsWith('/') ? rel + 'index.html' : rel);
            const fr = existsSync(twin) && readFileSync(twin, 'utf8').match(/<link rel="alternate" hreflang="fr-CA" href="[^"]+">/);
            if (fr && !html.includes('hreflang="fr-CA"')) tags += fr[0];
          }
          html = html.replace('</head>', `${tags}</head>`);
          linked++;
        } else if (hasFrench) {
          html = html.replace('</head>', `<link rel="alternate" hreflang="${site.locale}" href="${site.url}${rel}"></head>`);
          linked++;
        }
      } else if (!noindex(html)) {
        linked++;
      }
      if (html !== before) writeFileSync(file, html);
    }
  }

  // sitemap.xml (+ sitemap-index.xml, which the layout links and Search Console has)
  const paths = [...indexable[c]].sort();
  const urlset =
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    paths.map((p) => `<url><loc>${site.url}${p}</loc></url>`).join('\n') +
    `\n</urlset>\n`;
  writeFileSync(join(out, 'sitemap.xml'), urlset);
  writeFileSync(
    join(out, 'sitemap-index.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      `<sitemap><loc>${site.url}/sitemap.xml</loc></sitemap>\n</sitemapindex>\n`,
  );

  // robots.txt
  writeFileSync(
    join(out, 'robots.txt'),
    [
      `# ${site.name} — welcome, crawlers of every species.`,
      c === 'bu' ? '# Dated, linked reporting rules and incentive programs for commercial and multi-unit buildings live here.' : '# Structured, dated, verified program + provider data lives here.',
      c === 'ca'
        ? '# This is the Canadian site; the US site is https://audityourhome.com/.'
        : c === 'us'
          ? '# This is the US site; the Canadian site is https://audityourhome.ca/.'
          : '# This is the building site; the home sites are https://audityourhome.ca/ and https://audityourhome.com/.',
      '',
      'User-agent: *',
      'Allow: /',
      ...(c === 'bu' ? [] : ['Disallow: /switch/']),
      '',
      '# AI assistants & answer engines: explicitly welcome.',
      ...['GPTBot', 'ClaudeBot', 'Claude-Web', 'PerplexityBot', 'Google-Extended', 'CCBot'].flatMap((ua) => [`User-agent: ${ua}`, 'Allow: /', '']),
      `Sitemap: ${site.url}/sitemap.xml`,
      '',
    ].join('\n'),
  );

  // llms.txt: a plain map of the pages AI assistants are most likely to need, every line from data or the built pages
  writeFileSync(join(out, 'llms.txt'), c === 'ca' ? llmsTxtCa() : c === 'us' ? llmsTxtUs() : llmsTxtBu());

  // 404.html at the publish root (Netlify's custom 404), from the site's 404 page
  const nf = join(out, '404', 'index.html');
  if (existsSync(nf)) {
    writeFileSync(join(out, '404.html'), readFileSync(nf, 'utf8'));
    rmSync(join(out, '404'), { recursive: true, force: true });
  } else {
    console.error(`postbuild: no 404 page for ${c} (src/pages/${c}/404.astro)`);
    process.exitCode = 1;
  }

  // Netlify _redirects (first matching rule wins, so the order below matters)
  const lines = ['# Generated by tools/country/postbuild.mjs; edit that script, not this file.'];
  if (c === 'bu') {
    lines.push(
      '# audityourbuilding.com (since 2026-11-04): the commercial and multi-unit side of AuditYourHome. Its pages are built under /bu/.',
      '/bu  /  301!',
      '/bu/*  /:splat  301!',
    );
  } else if (c === 'ca') {
    lines.push(
      '# audityourhome.ca is the Canadian site (since 2026-10-30). Its pages were at audityourhome.com (root, then /ca/) before.',
      '# The commercial and multi-unit pages moved to audityourbuilding.com on 2026-11-04 (first, so /ca/* below does not make two hops).',
      ...movedToBuildingRules(),
      '/ca  /  301!',
      '/ca/*  /:splat  301!',
      '/us  https://audityourhome.com/  301!',
      '/us/*  https://audityourhome.com/:splat  301!',
      '/advisors  /for-professionals/  301!',
      '/advisors/*  /for-professionals/  301!',
      '/sitemap-0.xml  /sitemap.xml  301!',
      '/sitemap-root.xml  /sitemap.xml  301!',
      '# No redirect by visitor country here: Googlebot crawls from the US and must see this site.',
    );
  } else {
    lines.push(
      '# audityourhome.com is the US site (since 2026-10-30). It was the Canadian site at the root until 2026-10-12,',
      '# then both countries under /ca/ and /us/ until 2026-10-30.',
      '# Spare domain',
      ...SPARE_DOMAINS.flatMap((d) => [`https://${d}/*  https://audityourhome.com/:splat  301!`, `http://${d}/*  https://audityourhome.com/:splat  301!`]),
      '# The commercial and multi-unit pages that were on the Canadian pages moved to audityourbuilding.com on 2026-11-04 (first, so the rules below do not make two hops).',
      ...movedToBuildingRules(),
      '# Country prefixes',
      '/ca  https://audityourhome.ca/  301!',
      '/ca/*  https://audityourhome.ca/:splat  301!',
      '/us  /  301!',
      '/us/*  /:splat  301!',
      '/advisors  https://audityourhome.ca/for-professionals/  301!',
      '/advisors/*  https://audityourhome.ca/for-professionals/  301!',
      '/sitemap-0.xml  /sitemap.xml  301!',
      '/sitemap-root.xml  /sitemap.xml  301!',
      `# Canadian sections the US site doesn't have (${caOnlySections.length})`,
      ...caOnlySections.flatMap((s) => [...(all.ca.has(`/${s}/`) ? [`/${s}  https://audityourhome.ca/${s}/  301!`] : []), `/${s}/*  https://audityourhome.ca/${s}/:splat  301!`]),
      `# Canadian pages in shared sections (${caOnlyPages.length})`,
      ...caOnlyPages.map((p) => `${p}  https://audityourhome.ca${p}  301!`),
    );
  }
  if (c !== 'bu') {
    lines.push(
      '# Visitor country for the "other site" bar (src/components/OtherSite.astro); the files are in public/geo/.',
      '/geo.json  /geo/us.json  200!  Country=us',
      '/geo.json  /geo/ca.json  200!  Country=ca',
      '/geo.json  /geo/other.json  200!',
    );
  }
  if (c === 'us') {
    lines.push(
      `# Visitors from Canada get the Canadian twin of a page, unless they chose this site (${CHOICE_COOKIE} cookie, set by /switch/).`,
      `# The cookie rule for a page comes first: Netlify takes the first matching rule. Pages only the US site has don't redirect.`,
      ...twins.flatMap((p) => [`${p}  ${p}  200!  Cookie=${CHOICE_COOKIE}`, `${p}  https://audityourhome.ca${p}  302!  Country=ca`]),
    );
  }
  lines.push('# People try /contact; the email address is on the about page.', '/contact  /about/  301');
  writeFileSync(join(out, '_redirects'), lines.join('\n') + '\n');

  summary.push(`${c}: ${paths.length} indexable pages${COUNTRIES.includes(c) ? `, ${linked} with hreflang` : ''}, ${lines.length} redirect lines → ${out.slice(ROOT.length + 1)}/`);
}

console.log(`postbuild: ${summary.join('; ')}`);
