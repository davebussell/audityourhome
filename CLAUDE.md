# audityourhome.ca + audityourhome.com + audityourbuilding.com — rules for Claude

Portfolio-wide rules and the registry of every site live in `davebussell/portfolio-hq` — read its CLAUDE.md too, then `README.md` here.

## Every chat
1. **First:** attach this repo (`list_repos`, then `add_repo` with push access) and clone it. Work in that clone. Do not start from the
   laptop folder (`OneDrive\Desktop\audityourhome`, stale since Oct 12), a zip or the live site.
2. **Push at milestones**, not only at the end: a chat's workspace can disappear (it already did once for this site).
3. **Last:** commit, push to `main`, deploy (below, with Dave's OK in the chat), then confirm the live URLs. "Done" means pushed **and** live.
   Never deploy anything that is not pushed first: on 2026-10-26 GitHub was two weeks and 300 files behind the live site because
   deploys had been uploaded from chat workspaces without a push.

## Two sites, one codebase (since 2026-10-30)
- **audityourhome.ca** = Canada, built from `src/pages/ca/`. **audityourhome.com** = United States, built from `src/pages/us/`. Both are
  AuditYourHome and both are served from the root of their own domain: `audityourhome.ca/cities/toronto/`,
  `audityourhome.com/cities/phoenix/`. Dave decided this on 2026-10-30 (he had chosen audityourhouse.com for the US the day before;
  that domain now redirects to audityourhome.com).
- A page's country comes from its build path (`countryOf(Astro.url.pathname)`, `src/lib/country.ts`); its published address is
  `publicPath()` of that (the prefix dropped). **Every link in the source is root form** (`/tests/radon/`), never `/ca/...` or `/us/...`.
  Cross-site links go through the other site's `/switch/` page (`switchUrl()` in `src/lib/country.ts`; `public/switch/index.html`),
  which sets the `ayh_site` cookie there and continues to the page. The header's country control (since 2026-11-02, Dave's ask) is a small
  flag for the current site that opens a menu with the other country (`CountrySwitch.astro`, SVG flags in `Flag.astro`; not emoji, which
  Windows shows as letters); it's in the desktop row and next to Menu on phones.
- Per-site config: `SITES` / `siteFor(country)` in `src/config/site.ts` (domain, url, tagline, description). `SITE` is the Canadian config
  and the operator's details. Canonical, og:url, hreflang, JSON-LD (`absolutize()` in `src/lib/schema.ts`) and the footer follow it.
- `npm run build` = `astro build` → `tools/glossary/link.mjs` (ca and us pages only) → `tools/country/postbuild.mjs`, which splits `dist/`
  into **`dist-ca/`**, **`dist-us/`** and (since 2026-11-04) **`dist-bu/`** (shared assets + that site's pages at the root), writes
  cross-domain hreflang between twin pages, each site's `sitemap.xml` (+ `sitemap-index.xml`), `robots.txt`, `404.html` and `_redirects`.
  It fails if an Astro page is built outside `src/pages/ca`, `src/pages/us` or `src/pages/bu`, so no global pages: about, privacy,
  credits, 404 and account live under each site's tree.
- **Country routing** (`dist-us/_redirects`, all generated): visitors from Canada who request a page the Canadian site also has get a 302
  to `https://audityourhome.ca<same path>` — unless the `ayh_site` cookie is set (a `200!` rule per page comes first; Netlify takes the
  first match). Pages only the US site has don't redirect. The old Canadian addresses on audityourhome.com (the site was Canadian at the
  root until 2026-10-12, then under `/ca/`) 301 to audityourhome.ca: `/ca/*`, whole Canadian-only sections (`/provinces/*`, `/services/*`,
  `/calculators/*`…) and one rule per Canadian-only page in shared sections (cities, glossary, programs, find, heat-pumps, issues, tests).
  `audityourhouse.com` (a domain alias of the US Netlify site) 301s to audityourhome.com. **The Canadian site never redirects by
  country**: Googlebot crawls from the US and would never see it; `OtherSite.astro` shows a "You're on the Canadian site" bar to US
  visitors instead (and to Canadians on US-only pages), fed by the `/geo.json` rewrite (`public/geo/*.json`).
- The dev server keeps the prefixes (`/ca/...`, `/us/...`, `/bu/...`), so root-form links don't resolve in `npm run dev`; check built
  output (`npx http-server dist-ca`, or `python3 -m http.server 4400 --directory dist-ca`).

## Third site: audityourbuilding.com (since 2026-11-04)
Dave bought audityourbuilding.com on 2026-11-04 and asked to move everything about **commercial buildings and multi-unit (apartment,
condo, strata) buildings** off the two residential sites onto it. The residential sites are for houses, duplexes, triplexes and single
condo units; the building site is for owners and managers of commercial, institutional, industrial and 4+ unit residential buildings
(Canada only, for now). **Do not put commercial or apartment-building content back on the residential sites**; add it to the building site.
- **Pages:** `src/pages/bu/`, published at the root of audityourbuilding.com (`/audit-levels/`, `/commercial-energy-audit/toronto/`).
  Home, 70 city pages plus a hub (`/commercial-energy-audit/`), audit levels (the three ASHRAE levels), apartments and condos, reporting
  rules, incentives, four articles (the recommissioning article added 2026-12-15), how it works, the request form, about, privacy, credits, thanks, 404. As on the other sites, every
  link in the source is root form; links to a residential site are full URLs (`BUILDING.homeCa.url`).
- **It is not a "country".** `Country = 'ca' | 'us'` in `src/lib/country.ts` is unchanged. The building site has its own config
  (`src/config/building.ts`: `BUILDING`, `buildingUrl(path)` for links from the residential sites, `buildingPath()`, `isBuildingPage()`),
  lib (`src/lib/building.ts`), layout (`src/layouts/BuildingBase.astro`), components (`src/components/building/`) and styles
  (`src/styles/building.css` over `global.css`: blueprint blue `--heat: #1F5FA8`, cool paper, cyanotype `--bp`, crop-mark `.sheet`).
  It has no `/geo.json` "other site" bar and no country routing.
- **Data:** `src/data/building/{commercial,cities,articles}.json`. `tools/building/extract.mjs` moved it out of the residential data on
  2026-11-04 and the files were edited by hand afterwards, so **do not re-run the script** (it refuses without a flag). The Toronto
  article is an Astro page (`src/pages/bu/articles/energy-audit-services-toronto.astro`).
- **Form:** Netlify form `building-audit-request` (`RequestForm.astro`, `/request/`), which emails dave@clickshift.ca like the others.
  Consent text and `about`/`how-it-works` say participating firms "may pay us a referral fee" and replies come "within one business
  day"; both are mirrored from the residential sites, so change them if commercial works differently.
- **What the residential sites keep:** a pointer (`src/components/BuildingPointer.astro`: city pages, the services hub, the professionals
  page), a link in the header menu and the Canadian footer, and a one-line note in the request forms (`LeadForm.astro`). The forms no
  longer offer "multi-unit" or "commercial" (`LeadForm`, `QuoteForm`, `LeadFormUS`, `BUILDINGS` in `src/lib/account/catalog.ts`; the
  database check still accepts the old values for legacy rows). Factual program notes that mention multi-unit buildings (Alberta CEIP,
  Victoria's Strata Energy Advisor Program, heat-pump multi-unit bonuses, CO-alarm rules) were left on purpose.
- **Old addresses:** `/services/commercial-energy-audit/*` and the three building articles (with and without the old `/ca/` prefix) 301 to
  the building site from both residential domains (`MOVED_TO_BU` in `tools/country/postbuild.mjs`, placed ahead of the `/ca/*`
  wildcards so there is never a two-hop chain). `dist-bu/_redirects` only turns `/bu/*` into `/*`.
- **Counts that can't drift:** the commercial service no longer counts, so "15 services" comes from `SERVICE_COUNT` (and `CITY_COUNT`) in
  `src/lib/local-counts.ts`, read from the generated index. `tools/local-pages/gen_pages.py` has `SKIP_SERVICES = {'commercial-energy-audit'}`
  so regenerating the city pages can't bring the commercial service back.
- **Photos:** two pictures belong to the building site (`BUILDING_PHOTO_KEYS` in `src/lib/photos.ts`); the shared credits page leaves them
  out and `src/pages/bu/credits.astro` lists them. Postbuild keeps assets that only building pages use (`buildingOnly`) out of `dist-ca`
  and `dist-us`.
- **Analytics:** it reuses the portfolio GA tag (`G-QK0ETT28BD`, `content_group` "building") and the Clarity project. The tag is in the
  page source, so after the first deploy count the `gtag/js?id=G-QK0ETT28BD` includes in the live HTML: if there are two, the project
  also has the portfolio's Netlify snippet injection ("ga4-portfolio") and every view would count twice; tell Dave to remove the snippet
  (Project configuration → Build & deploy → Post processing). Dave still needs a Search Console property for audityourbuilding.com
  (submit `/sitemap.xml`) and a GA split if he wants one.
- **Netlify:** its own project, **`audityourbuilding`** (`a8074ca1-136b-45bc-934c-b3e2c9470c68`, created 2026-10-29, same team as the
  others), serving `dist-bu/` from `netlify.bu.toml` (`AYH_SITE=bu`, which postbuild checks against `SITE_NAME`; the project is named
  exactly that). The domain, DNS, www redirect and certificate were already working on 2026-11-04 because the project was serving a
  "Launching soon" page (deploy `6aeb3cb6f3fadba36951c0d6`, a Netlify form `notify` with one signup in it). Our first deploy replaces
  that page, so it needs Dave's OK in the chat; the old deploy stays in Netlify's history and can be re-published there. The `notify` form
  has one signup (a visitor's email, which we have not read): Dave should look at it, and export it if he wants to write to that person,
  before the page is replaced. The project's form notification ("Email dave@clickshift.ca on new submission from any form", checked
  2026-11-12) covers the new `building-audit-request` form too.
- **Never mention** WillScot (WSC), Transcat (TRNS) or McGrath RentCorp (MGRC) on any of his sites.

## Auto-replies and partner routing (added 2026-11-12, Dave's decision)
- `netlify/functions/submission-created.mjs` runs on every VERIFIED Netlify Forms submission (spam never reaches it). Logic in
  `netlify/autoreply/core.mjs` (pure, testable: `plan(payload)` returns the emails to send); partners in `netlify/autoreply/partners.mjs`.
- It emails the person straight away from the site's contact@ address (`replyTo` per site in `SITES`: contact@audityourhome.ca,
  contact@audityourhome.com; the building site still uses Dave's), in French for French requests: what
  happens next, matching the form's promise (one company sees it, usually within one business day). Forms: `audit-request`,
  `heat-pump-quote`, `us-question`, `building-audit-request`. Wording follows the request's service (`serviceOf()`: the `service`
  field, else the `context`), so a radon or lead-paint request isn't told about an EnerGuide visit.
- **Routing (Dave, 2026-11-12): only to partners who have agreed.** A request is forwarded to one partner only when that partner has
  `agreed: true` and matches the site, form, service and postal prefix or region. Otherwise the reply says we'll match them by hand and
  the morning lead digest (scheduled task "Morning lead digest", 7:40 daily) shows it to Dave.
- **Direct feed switched on (Dave, 2026-11-28: "enable the ability to have leads feed direct to dealers, installers and energy
  auditors").** Two partners are `agreed: true`, because each had said in writing on 2026-11-18 that it wants our requests:
  **Energy Werx** ("Leads can go to info@ewx.ca", Leslie Payne): every Ontario energy-audit request (the form's Ontario areas, or a
  postal code starting K, L, M, N or P); **Energie3R** ("Au plaisir de recevoir d'autres demandes", Caroline Reeves): energy-audit
  requests with an H postal code (Montréal and Laval), sent in French (`lang: 'fr'`). Both free, one company per request, with
  contact@audityourhome.ca in copy. Greener Homes (Surrey) stays `agreed: false`: no answer yet. Everything else is still matched
  by hand. A local partner placed above a wider one in `partners.mjs` takes its own area first.
- **Nothing has ever been sent (found 2026-11-28).** Netlify shows "No environment variables set" for `audityourhome-ca`, the
  team has no shared variables, and Gmail holds no reply to, or copy of, any auto-reply: `RESEND_API_KEY` was never pasted, so
  since 2026-11-12 the function has logged "skipped" for every request. The earlier lines here that call the Canadian auto-reply
  "live" describe the code, not what happened. **It starts the moment Dave adds the key** (Resend → API keys → create one with
  sending access for audityourhome.ca; Netlify → `audityourhome-ca` → Project configuration → Environment variables → add
  `RESEND_API_KEY`, secret, scope Functions; the same in `audityourhome` for the US site; then "Trigger deploy" or the next
  push, because functions read variables at deploy time). After that: submit one labelled test from an Ontario postal code with
  the service left on energy audit and read the function log for "sent homeowner" and "sent partner:energy-werx" (tell Energy
  Werx first that a test is coming, or test with a non-Ontario postal code to check the homeowner reply alone).
- **US (2026-11-28):** audityourhome.com is `live: true` and sends through the verified audityourhome.ca domain (From
  contact@audityourhome.ca, replies to contact@audityourhome.com) until its own domain is verified in Resend. `us-question` can be
  routed too (the US forms ask consent to share with one company since 2026-11-22). There is no agreed US partner yet, and the US
  Netlify project needs `RESEND_API_KEY` (Dave pastes it) before anything is sent.
- **One sender for all three sites (Dave, 2026-11-28, late: "use the .com to reply to all three sites"):** every
  acknowledgement and partner forward is to go out from contact@audityourhome.com, with replies to the same address,
  and the building site's replies are to be switched on. **Merged and live on 2026-11-30**: Dave removed bethepuck.com from Resend (done in his Chrome), audityourhome.com was added and verified the same morning (DNS in GoDaddy: TXT `resend._domainkey`, CNAME `send` and `rsend` → `*.forge.rmta.net`), and the key "Audit Your Home (new)" (full access, so every domain) is in all three Netlify projects. Before that: The change is ready on branch **`reply-from-com`** (`SITES`
  in `netlify/autoreply/core.mjs`; `plan()` tested for the three sites) and is **not merged**: a send from a domain
  Resend has not verified is refused, so merging early would stop the Canadian replies that work today. Merge it to
  `main` (a push deploys all three sites) only when (1) audityourhome.com shows Verified in Resend → Domains and
  (2) all three Netlify projects (`audityourhome-ca`, `audityourhome`, `audityourbuilding`) hold a `RESEND_API_KEY`
  that covers that domain (an "All domains" sending key does). Dave was doing both that evening: removing
  bethepuck.com from Resend to free a slot (the free plan holds three domains; **guiltfreetakeout.com must stay**,
  its sign-in emails go through Resend) and adding audityourhome.com, whose DNS records go in GoDaddy. A reply to a
  lead written by hand, from any of the three sites, also goes from contact@audityourhome.com from now on.
- **Sending:** Resend (account "clickshift", GitHub login). `SITES` in core.mjs has `live` per domain: audityourhome.ca is live (domain
  added in Resend 2026-11-12, DNS at GoDaddy: TXT `resend._domainkey`, CNAME `send` and `rsend` → `*.forge.rmta.net`; the root has had
  Google MX and SPF since 2026-11-21 for contact@, which Resend's `send` subdomain doesn't touch). audityourhome.com and audityourbuilding.com stay `live: false` until Dave upgrades Resend (the free plan allows
  3 domains: guiltfreetakeout.com, bethepuck.com, audityourhome.ca) and their domains are verified. The function needs
  `RESEND_API_KEY` in the Netlify project; without it it logs "skipped" and sends nothing. Dave creates and pastes keys; never handle one.
- Test without sending: stub `globalThis.fetch` and call `handler({ body: JSON.stringify({ payload }) })`, or call `plan()` directly.

## One ending per ask (2026-12-23, Dave: different forms, buttons and thank-yous by what people are looking for)
- `netlify/autoreply/topics.mjs` reads what a visitor asked for (`topicOf(form, data)`): radon, well, lead, asbestos, mould, co and wood
  from the page the form sits on (`visit-…` = a test guide, which promises a registered energy advisor; the plain key = a local test page,
  which promises the right professional or lab), quote, plan and tests on the US site, reporting, incentive and looking on the building site
  (its `need` and `timeline` fields). No key = the general home energy audit or building audit.
- The forms use it for their thank-you address (`/thanks/?sent=1&for=<key>`), button and message prompt; `src/lib/thanks-endings.ts` +
  `ThanksEndings.astro` hold the endings; `core.mjs` words the reply. A new key needs all three. French forms only ask for an advisor, so
  they have one ending.
- **Wording only.** `serviceOf()`, `matchPartner()` and `partners.mjs` are unchanged, so who receives a request is the same as before.
  Open question for Dave: general requests (home, city, province, planner, cost, directory pages) read as `other` in `serviceOf()`, so
  they are never forwarded to Energy Werx or Energie3R; only French pages, the home energy audit local pages and provider pages are.

## The quiet sky (2026-11-11; replaced the 2026-11-04 "sky look" after feedback that it looked kitschy)
On 2026-11-04 Dave asked for "the floating in the clouds and flying to a better place kind of feeling": drifting clouds, a sun, a paper
plane, the audit steps as a flight path, a lift-off when a plan was ready and a cloud edge on every footer. On 2026-11-11 he passed on
feedback that it looked kitschy and chose "Quiet sky" for all three sites: keep a soft blue-to-white wash at the top of each page, drop
every picture and every animation. Don't bring back clouds, planes, lift-off, flight wording ("Cleared for take-off") or looping motion.
- **Files:** `src/styles/sky.css` (the wash, plus `main.flush + footer…`), `src/components/Sky.astro` (one empty `aria-hidden` div, first
  child of `<body>` in `Base.astro` and `BuildingBase.astro`). `sky-art.css` and `tools/sky/make-sky-art.mjs` were deleted.
- **The wash:** a gradient `--sky-1` → `--sky-2` (at 150px) → `--sky-3` → `--paper`, with two soft white radial lights on top (`.sky::before`),
  440px tall on pages and 680px with `sky="hero"` (360/540px on phones). The building site uses the same wash, cooler, with a faint
  drawing grid (28px, 5% blue) that fades out by 90% of the band. Tokens: `global.css` `:root` (`#D9EAF6 / #E6F1FA / #EFF6FC`) and
  `building.css` under `html[data-site='building']` (`#DCE6F0 / #E6EDF4 / #EDF2F7`).
- **Why that pale:** hero labels (`.eyebrow`, mono, `--heat-deep` `#B84713`) sit straight on the wash with no tag behind them, and need 4.5:1.
  Measured on 2026-11-11 with `scratchpad/qa/sky/contrast-collect.mjs` + `contrast-analyse.py` (text hidden, pixels behind each text run):
  every hero label passes, tightest 4.54:1 (US planner, phone). Darken the wash and that breaks first. Below AA and unchanged since before
  the sky: white text on the orange buttons (3.7:1), the `--warn` chips (3.4:1) and the red "Your" in the building logo (a logo).
- **Journey bar** (`src/components/JourneyBar.astro`): a plain stepper. A thin four-part line (done stages in `--pine`, the current one in
  `--heat`, aria-hidden) over four numbered cards, which are the real links. `ticks` marks earlier stages done (the planner results);
  on phones the cards go two by two and only the current one keeps its description.
- **Footer:** a straight edge with the normal gap. `flushFooter` on a page that ends in a full-width dark band (the .ca home's
  service-organization band, the building home's request band) removes the gap.
- **Motion:** none at rest. Small hover and focus transitions only (0.12–0.4s: borders, shadows, a 2px card lift, a slight photo zoom);
  the photo "REC" dot and the housing-portrait glow are static.
  The glossary popover fade and the planner's validation nudge are the only keyframes left. Check: `document.getAnimations().length === 0`
  on a loaded page (`scratchpad/qa/sky/anims.mjs`).
- **Gotcha, CSS order:** the bundler emits shared CSS chunks alphabetically by chunk name, not in import order, so two equal-specificity
  rules in `global.css`, `sky.css` and `building.css` can swap. The building site's overrides therefore use `html[data-site='building'] …`
  (higher specificity) and its tokens are set on `html[data-site='building']`, not `:root`. Scoped component styles (`[data-astro-cid]`,
  specificity 0,2,0) beat a plain class in `sky.css` too.

## Top picks: heat pumps (2026-11-12, Phase 0 and Phase 1 of the plan)
On 2026-11-12 Dave asked for "our top three recommendations based on a full analysis" in every product category, instead of pages of
data: the best quality or highest performing option, the best self-install option and the best economical/return on investment option, per
region, on both home sites and later the building site. The plan is the Claude Doc "Top picks and site flow: improvement plan"
(claude.ai/artifact/MxfwsnxcMpRZ4SPQwL64Vy). Dave approved all eight of its decisions the same day ("Love the plan and agree with the
recommendations"): slot names **Best performance / Best do-it-yourself / Best value** (the middle one renamed only where do-it-yourself makes
no sense); do-it-yourself picks are shown even when they lose a rebate, with the warning; picks per **climate profile** (the 16 in
`src/data/climate/{ca,us}.json`), with rebates and prices per province or metro; **warranty terms stand in for reliability** until brokered
quotes give installer feedback; gear (radon and air monitors) gets first-hand tests; **two sellers per gear pick**; installed prices are
**ranges** from published sources plus brokered quotes, never a single price; **heat pumps first**. Roadmap after this: gear and the other
upgrades, then the flow between pages, then the building site.
- **Data:** `tools/picks/build_heatpumps.py` builds `src/data/picks/heatpumps.json` from `src/data/heatpumps/estar.json` (ENERGY STAR rows,
  built by `tools/heatpumps/build_estar.py`; the cloud proxy blocks data.energystar.gov, so refresh it where the site is reachable and never
  route around the block), `brands.json` (where each brand sells, warranty per country, price tier, lines) and the climate profiles.
  Hand-kept inputs live in `tools/picks/heatpumps-overrides.json`: `checked` (the review date printed on every card), slot wording, the
  gates text, value tiers, the do-it-yourself rule, manual runner-ups (`us/room/diy`: Midea's window heat pump), installed-price ranges with
  sources (`costs`: FurnacePrices.ca for Canada, EnergySage for the US), `exclude`, `locks` (pin a pick) and zone notes. `npm run picks` =
  build + check. Re-run it after a new ENERGY STAR pull or a brands.json change, read the diff of heatpumps.json, then bump `checked`.
- **Method** (also printed on `/heat-pumps/how-we-pick/`, from the same JSON, so the page can't drift): three situations (`ducted` 22,000–48,000
  BTU/h, `ductless` one head of 11,000–24,000, `room` 6,000–12,500); gates: brand confirmed on sale in that country, warranty terms read for
  that country, A2L refrigerant (R-454B or R-32), variable-speed, ENERGY STAR cold-climate in cold and mixed zones, NRCan-rebate-like in Canada's cold zones, and in
  very cold and extreme zones at least 80% / 85% of rated heat kept at 5°F (−15°C). Each metric is scaled 0–1 across the systems that passed
  and weighted by the zone's kind (`WEIGHTS`: cold kinds lean on COP and heat kept at 5°F, hot ones on SEER2/EER2). Performance = top score
  (runner-up from another brand); value = top score among budget and mid-tier brands; do-it-yourself = the best MrCool DIY series that
  passes the cold gate, marked "plan it as a supplement" (`supplementOnly`) below the zone's minimum heat kept. 144 picks across 16 zones.
- **Build gate:** `tools/picks/check.mjs` runs first in `npm run build` and fails it when a performance or value pick is missing, a brand
  isn't on sale there or has no warranty terms, a pick uses an older refrigerant, a Canadian cold-zone pick no longer meets NRCan's
  thresholds, a picked pairing has left the ENERGY STAR data, or `checked` is more than 180 days old (warning at 90).
- **Not eligible yet** (no warranty terms read for that country): Canada LG, Samsung, Panasonic, Nordyne brands, Midea, Hitachi, DuraSTAR
  (York, TCL, Innova, Payne and AUX got Canadian terms 2026-12-14; `npm run picks` not re-run since, so they compete only from the next run);
  US Panasonic, Hitachi, TCL, AUX, Cooper & Hunter, DuraSTAR, Innova. Reading their warranty pages into `brands.json` lets them compete.
  Other known gaps: no per-model installed prices (ranges by system type only), and every rating stops at 5°F (−15°C).
- **Pages:** `/heat-pumps/picks/` (zone finder + every zone), `/heat-pumps/picks/<zone>/` (7 Canadian, 9 US: the three picks per situation,
  "Why each pick won" with the specs table, the price line, a checklist and the quote form), `/heat-pumps/how-we-pick/`. Routes in
  `src/pages/{ca,us}/heat-pumps/picks/` and `how-we-pick.astro`; markup in `src/components/picks/` (`TopPicks`, `ZonePage`, `ZoneFinder`,
  `PicksIndexPage`, `HowWePickPage`), words and lookups in `src/lib/picks.ts`, styles in `src/styles/picks.css`. The title and h1 name
  the region the way people search ("Best heat pumps for Southern Ontario and southern Quebec", `zoneWhere()`); the zone's label is the eyebrow.
- **Where the picks show:** the hub's `#top-picks` (finder + zone list); every Canadian province page `#picks` (BC, Ontario and Quebec span
  two zones and get one block per zone, headed by the profile's region name); every US metro page `#picks` (hot kinds open on
  "House with ducts"); `/fr/thermopompes/` `#choix` in French (two Quebec zones, "Demander un conseiller" goes to the French form); the CA
  planner's rebates path (a button beside "Match me with one heat pump contractor") and the full plan's older-central-AC card; the US planner's rebates path and
  its climate section. "Get quotes for this" fills the quote form's `brands` field with the pick's name and model (no personal data).
- **Zone finder:** `ZoneFinder.astro` maps the first three characters of a postal code (`FSA_ZONE_RULES`: by letter, then two- and
  three-character prefixes; rural BC `V0` asks the reader to choose) or a ZIP3 (`zip3Zones()`: the metro's zone, or the nearest metro within
  200 miles) to a zone and goes to its page. Nothing typed is sent or stored; only the zone key is kept (`localStorage` `ayh_zone_ca|us`).
- **Analytics (GA4, keys only):** `pick_view` (a block first scrolls into view), `pick_situation` (tab), `pick_quote`, `pick_maker`,
  `pick_open` ("Why we picked it"), with `market`, `zone`, `situation`, `slot`, `brand`; `zone_set` (`market`, `zone`) from the finder.
  Never send a postal code, ZIP or anything a visitor typed.
- **Gotchas:** the global `section { padding: 64px 0 }` hits `section.tp`, so `.tp` sets `padding: 0`. French cards need no-break spaces
  before `°C` and `%` (` `) and French joining words in multi-brand names (`pickName(p, 'fr')`: "Comfort-Aire et Century"); line names
  stay the maker's. BC has two "Home Renovation Rebate" offers, so rebate names are de-duplicated (`uniqueNames()`), and income-qualified
  or free-upgrade programs are left out of the card line (they stay on the province and metro pages).

## Gear picks (2026-11-12, Phase 2 of the plan, first two categories)
The `/products/<category>/` pages are moving from three loosely labelled picks to the plan's three slots. For gear the middle slot is
**Easiest to live with** (do-it-yourself makes no sense for a monitor). Done so far: **radon monitors and kits** and **air quality monitors**,
on both sites. Still on the old list (`src/data/products.json`, `src/data/us/products.json`) and next in line: air purifiers, CO alarms,
dehumidifiers and hygrometers, water testing. Research notes for those (specs, prices, sellers, sources) were gathered on 2026-11-12;
dehumidifiers still need ENERGY STAR integrated energy factors per model (the product finder's PDF exports,
`energystar.gov/productfinder/product/certified-dehumidifiers/details/<id>/export/pdf`, can be read with WebFetch), and water testing
should build on the per-province well testing data already in `src/data/calc/health.json` (free bacteria tests in ON, AB, PE, NL, YT).
- **Data:** `src/data/picks/gear.json`, by hand: `checked`, slot wording, and per category `decidedBy`, `gates` (a list, or `{ ca, us }`),
  `sources` (each may carry `markets: ['us']`), and per country three picks with `name`, `model`, `why`, `facts`, `watch`, `price` (what the
  named seller listed on `checked`), `sellers` (Amazon as a search query through `src/lib/affiliate.ts`, or an https URL), and `onlySeller`
  when only one store sells it (IKEA). Two sellers per pick is Dave's rule; `tools/picks/check.mjs` fails the build on a missing slot, fact,
  gate, source or second seller without a reason, and warns on a missing price. Same 90/180-day review clock as the heat pump picks.
- **Markup:** `src/components/picks/GearPicks.astro` (cards reuse the `.tp-card` styles; slot `easy` takes the navy accent) with a "How we
  picked" box: what decides the slot, the gates, and the sources. It says plainly that we haven't run our own side-by-side tests yet; Dave
  chose first-hand tests of radon and air monitors this winter, and their results belong there once they exist. The category pages render
  it when `gear.json` has the category and keep the old list otherwise; the `/products/` indexes list the new picks' names in slot order.
- **The radon gate:** C-NRPP's approved list of consumer monitors (https://c-nrpp.ca/consumer-erm-report/) is the only independent list in
  North America, so it gates both sites. Airthings' Corentium Home 2 (June 2025) is not on it yet; the original Corentium Home is. US
  long-term kit: Kansas State University's National Radon Program Services ($30 with the lab). Canada: C-NRPP-listed alpha-track kits.
- **Analytics:** `gear_seller` (`market`, `category`, `slot`, `seller`) when someone follows a seller button. Keys only.

## Buying guides (2026-11-12; Dave: "similar buyers guides" to FurnacePrices.ca's, with "an SEO and content authority edge")
Dave sent FurnacePrices.ca's footer (best-of reviews for furnaces, central AC, heat pumps, ductless and boilers; buyer guides for furnaces,
AC, heat pumps, boilers, HRV/ERV, air filtration, water heaters, smart thermostats, duct cleaning and commercial HVAC) and asked for the
same kind of guides with an edge. Their pages, read that day: the "best heat pumps" page has no date or named author, a brand grade "we
created" with no weights, and a mostly-BC rebate section with a rebate that expired in December 2023; the buying guide is national, with
no province or city prices and unsourced cost tables. They have a named founder with press mentions, about 15 brand reviews, calculators
and a site publishing since 2013, so we don't expect to beat them on head terms soon. **The edge every guide must carry:**
1. **Local numbers.** A national guide plus local pages whose figures are computed from that place's climate, prices and rebates.
2. **Proof on the page.** Exact certified models, a source and a date for every kind of number, the method, a named editor
   (David Bussell, `/about/#editor`), an updated date, Article + FAQ markup.
3. **Numbers only we publish**, computed from our own data (the first: heat pump vs gas furnace in every city).
4. **"Do you need it?" first**: the test that proves the need and the cheaper fix, before any product.
5. **Current rebates** from the program data, and (to do) French versions for Québec under `/fr/`.
Dave chose **heat pumps first** as the template. Next, in his list's order of value: furnaces (needs certified-model data; it's furnace
season), central AC, water heaters, smart thermostats, HRV/ERV, air filtration, boilers, duct cleaning (a "when to skip it" guide tied to the
duct leakage test pages). The commercial HVAC guide belongs on audityourbuilding.com.
- **The frame:** `src/components/guide/GuideShell.astro` + `src/styles/guide.css`. Props: `path`, `title`, `h1`, `eyebrow`, `crumbs`,
  `published`, `updated`, `asOf` (label + ISO date for each kind of number, printed as "What was checked when"), `toc`, `faqs`, `sources`,
  `methodHref`. Slots: `lede`, `short` ("The short version"), default (the sections), `method`. It prints the byline, the FAQ, the sources,
  "Who wrote it" and "How it's paid for" (Canada: one contractor's referral fee; US: no referral fees), and emits BreadcrumbList, Article
  (`articleSchema()` in `src/lib/schema.ts`, author = `EDITOR`) and FAQPage. Both about pages gained `#editor` ("Who edits this site").
- **Heat pump buying guide:** `/heat-pumps/buying-guide/` on both sites (`src/components/hp/BuyingGuidePage.astro`). Order: does it pay with
  what you heat with now → measure the house first → which type → our picks by zone (zone finder + best-performance pick per situation) →
  what the numbers mean (and the picks' gates) → sizing → cost to buy → cost to run → rebates → quote checklist → the local pages. The
  province pages (Canada) and metro pages (US) are its local versions; each now links up to the guide and the data page.
- **Heat pump vs gas furnace:** `/heat-pumps/vs-gas-furnace/` (`VsGasPage.astro`), the first "numbers only we publish" page: cost of heat
  from a cold-climate heat pump and a 95% furnace in all 70 Canadian cities and 26 US metros, the **gas price at which they tie**, a year
  of heat for a reference house (Canada), the gas account's fixed charges, and oil, propane and baseboards. Finding on 2026-11-12: the
  heat pump is cheaper to run than gas in 15 of 66 Canadian cities (all of Quebec, Nova Scotia and New Brunswick; within 10% in most of BC;
  gas wins in Ontario and the Prairies) and in 12 of 26 US metros. Say it straight: the pages do.
- **Where the numbers come from:** `src/lib/hp-run.ts` (`runRowsCA/US`, `runSummary`, wording helpers). Canada uses the calculators' city
  prices (`resolvePrices`, marginal "variable" prices, city overrides included), `systemEfficiency('ashpCold', hdd)` and the reference house
  (1966–1980 detached, 149 m²); the US uses `costsUS` (EIA state averages). Every sentence with a count or a range is built from these at
  build time, so a price update rewrites the pages. Don't hand-type a figure into a guide.
- **Known weak spot:** our Canadian installed prices cite FurnacePrices.ca (`src/data/picks/heatpumps.json` costs, and the planner's
  `model.json` costs). The guide adds the Dunsky/Canadian Climate Institute range as a second source; brokered quotes should replace both.
- **Gotchas:** the footer's live year is `id="year"`, so never use that id for a section (the yearly table is `#dollars`). `hp.css` keeps
  `.hp .dt th` on one line; wide tables use `.hp.guide table.g-num thead th` to wrap. Places that share prices and seasonal COP share one
  table line (30 Ontario cities would otherwise repeat). The heat pump menu on both sites now lists the buying guide, the picks and the
  data page.

## The November 6 review (Dave mailed himself a four-part review of both home sites: "Audit Your Home . ca fixes")
Dave chose four of its five buckets: **A** quick factual and consent fixes (`9aa20fe`), **B** planner logic (prerequisite-first next
step, municipality gating, eligibility statuses, utility gate, usage inputs), **C** a shorter "rebates first" planner path, **D** a French
site for the Québec-facing pages; **E** (provider terms, a transaction router, funnel analytics, a smaller navigation) is parked. Every
claim in the thread was checked against the official page before anything changed: **LogisVert's cold-climate rate is still $120 per
1,000 BTU/h** (the thread's $140 was a measure Hydro-Québec removed on August 25, 2025), so that number stayed; Rénoclimat's October 1,
2026 optional-evaluation rules and Mass Save's January 1, 2027 cut are real.
- **Québec (A):** the planner's evaluation step is province-aware (`PROVINCE_BOOKING[].optional` in `src/lib/find.ts`); the 11 Québec
  city pages, the audit-cost article and the Learn table drop the $150 assigned-evaluation path; rural Outaouais codes (J0X, J0V) model as
  Gatineau (`QC_RURAL` / `QC_AREA` in the CA planner), with every rural Québec FSA mapped to the nearest covered city.
- **Consent (A):** one rule on every surface: a request goes to one participating company, never more. "Request quotes" is "Match me with
  one contractor" (CA) and "Help me find an installer" (US). The CA privacy page has the affiliate section; product pages disclose above
  the first merchant link. US rebate records can carry a "Changing" note (Mass Save's 2027 drop, Austin Energy's loan date confirmed by
  the lender, California HOMES not open yet).
- **Prerequisite first (B):** neither planner tells everyone to "book the audit". CA: a province program carries `auditRequired`
  (`programs.json`, overridable per entry in `provinces.json`); step 1 names the programs that need the evaluation, or says it's optional
  and the quotes can start; city-only programs (Toronto HELP) show only on an exact city match, never for a rural code modelled on that
  city. US: `rebatePrereqs()` in `src/lib/us/plan-payload.ts` reads "assessment first / program contractor / pre-approval" from each
  record's text into `pre`, shown as chips; step 1 says which rebate pays on the assessment's findings.
- **Utility gate (B, US):** step 1 asks "Who sends your electric bill?" in every metro where a utility runs programs (`utilitiesFor`,
  `ask`), with "Another utility" and "Not sure". A rebate tied to a utility that isn't the homeowner's stays only through its gas side
  (the utility sells gas here and the home burns gas: `applies()` / `gasCustomer()` in `plan-client.ts`); with "Not sure" it carries an
  "if your utility" chip; what was left out is named once so a mis-tap is easy to spot. Programs are tied to utilities by name mentions in
  their `runBy`/name (`tiedTo`), so a sponsor must be named in the record: Boston's Mass Save records say "(Eversource and National Grid in
  the Boston area)" so municipal-light-plant customers aren't shown Mass Save for an all-electric home.
- **Honest totals (B, CA):** "Rebates in this plan" splits set amounts from amounts sized from a typical home, flags the product and
  R-value conditions on each item, and keeps the announced federal heat pump rebate ($2,000, not open) apart from the programs open now.
- **Usage over dollars (B):** both planners take a year of usage (kWh, m³ or litres; therms or gallons) under "Better: enter a year of
  usage" and calibrate from it (`calibrate(..., { mode: 'usage' })`); the dollar sliders stay as the fallback. No gas question is shown
  to a home with no gas appliance.
- **Rebates first (C):** both planners open with "What would you like help with?": *Find rebates for work I'm planning* runs a
  four-step path through the same form (location → projects → heating → where the project stands: status, timing, income-qualified
  programs or not) and ends in a rebate check per project; *Figure out what my house needs* is the six-step plan. The paths share one
  `show()`/`validate()` with step ids `1,'p',3,'t'` vs `1..6` (`FLOWS`, `setIntent()`, `maxIdx` by position); the steps nav is rebuilt
  per path. Results carry `data-mode="rebates"`, which hides the `.full-only` sections, and "Build my full plan" switches paths with every
  answer kept. The state lives in the hash as `mode=rebates&proj=…&stage=&when=&inc=` (CA also `nwin`, `ndoor`). CA
  (`finishRebates()` in `src/pages/ca/plan/index.astro`): every open entry of `src/data/calc/rebates.json` for the project, sized
  with `rebateAmount()` from a typical home (set amounts vs "about $X for …"), its product and R-value conditions, prerequisites read at
  build time (`rebateFacts()`: `pre` audit/reserve/contractor, `doors`, `deadline`, `amountText`, `cond`), a tally that counts the best
  program per project, and "what to do first" (evaluation first / optional / pre-approval / envelope before heat pump / what to ask
  for on quotes / federal timing). An entry can say `doors: false` (Rénoclimat); the regexes treat "evaluation is optional" as not
  requiring one. US (`finishRebates()` in `src/lib/us/plan-client.ts`): the metro's open rebates whose `keys` cover the project, with
  `pre` chips, `chg` (the "Changing" note) and `who`, the utility gate, and the same first-steps logic with `firstStop()`.

## The French site (2026-11-07, bucket D of the November 6 review)
The Québec-facing pages of audityourhome.ca exist in French under **`/fr/`** (`src/pages/ca/fr/`, built into `dist-ca/fr/`; the US
site never has them: postbuild's wildcard rule 301s `/fr/*` on audityourhome.com to audityourhome.ca). Pages: `/fr/` (home),
`/fr/planificateur/` (the door to the planner, which is still English: the quick-start form posts `postal` and `age` to `/plan/`),
`/fr/programmes/` + `renoclimat`, `logisvert`, `remise-federale-thermopompe`, `/fr/quebec/`, `/fr/villes/` + the 11 Québec cities
(Québec City's French slug is `quebec`), `/fr/trouver-un-conseiller/`, `/fr/comment-ca-marche/`, `/fr/thermopompes/`,
`/fr/a-propos/`, `/fr/confidentialite/`, `/fr/merci/` (noindex). Everything else (tests, calculators, the other 59 cities, the Ontario
directory) is linked "en anglais"; say so rather than hiding it.
- **Layout:** `Base.astro` takes `lang="fr"` (French header `FrHeader.astro` and footer `FrFooter.astro`, `<html lang="fr-CA">`,
  `og:locale fr_CA`, no "other site" bar) and `altPath` (the same page in the other language, root form). With `altPath` the layout
  emits the `fr-CA`/`en-CA` hreflang pair; an English twin also shows the "Cette page existe en français →" bar (`.lang-bar`, global.css).
  Every English twin carries `altPath` (home, plan, programs hub, the three program pages via `FR_PATH`, provinces/quebec, cities hub and
  the QC city pages via `frPath`, find, how-it-works, heat-pumps/quebec, about, privacy, thanks); the English footer links `/fr/`.
- **Postbuild** (`tools/country/postbuild.mjs`) strips only the `en-*` hreflang links the build left and keeps `fr-CA`: a French page keeps
  its pair as emitted; an English twin ends up with `fr-CA` + `en-CA` + `en-US` when the US site has the page, `fr-CA` + `en-CA` otherwise.
  The glossary linker skips `/ca/fr/` (the glossary is English).
- **Data:** `src/data/fr/programmes.json` is the hand-translated French of the three program records in `programs.json` (keep them in
  step: a fact changed in one changes in the other); `src/data/fr/villes.json` is generated by `node tools/fr/build-villes.mjs` from the
  research behind the city pages (`tools/local-pages/out/cities.json` + `src/data/local/cities/*.json`): numbers only, the French
  sentences are composed in `src/lib/fr/villes.ts` (climate, housing, heating shares, radon 2012 + 2024, wells); `src/data/fr/municipal.json`
  (French summaries of the six municipal programs, keyed by URL) and `src/data/fr/villes-notes.json` (the climate notes and hazards,
  keyed by city slug) are hand-written. Re-run the generator after `gen_pages.py`.
- **Components with a French mode** (`lang="fr"`): `EraBar`, `HousingPortrait`, `ThermalCompare`; `Photo` takes a French `hud` string.
  `FrLeadForm.astro` posts to the same Netlify form `audit-request` (hidden `langue=fr`, which Netlify doesn't store; the French
  `subject` and the `fr-…` `context` mark the request) and lands on `/fr/merci/`.
- **Numbers in French:** `n()` formats with `fr-CA` (narrow no-break space), `deg()` gives `−24,3 °C`, percentages are `14 %`.
- **Federal heat pump rebate (checked 2026-11-07):** the program page (updated November 5, 2026) now says heat pumps installed on or
  after **November 1, 2026** by an HVAC contractor are claimed retroactively once the portal opens (early 2027), nothing is paid before
  then, one rebate per household, receipts within six months, the program runs to March 2034, and it publishes the after-tax income
  table (Québec: $41,228 for one person to $140,225 for five or more). `programs.json`, `rebates.json`, `provinces.json`, the CA planner's
  federal-timing text and the rebates article were updated; the French page has the same facts.

## The buying-guide set (2026-11-13; Dave: "Can you build the other guides. I will push everything after")
Eight more guides on the GuideShell frame, a hub, and the commercial one on the building site. **Not pushed or deployed when written.**
- **Where:** `/buying-guides/` (hub, `GuidesHub.astro`) and `/buying-guides/{furnaces,air-conditioners,water-heaters,smart-thermostats,hrv-erv,
  air-filtration,boilers,duct-cleaning}/` on both home sites (`src/components/guide/*Guide.astro`, thin routes in `src/pages/{ca,us}/buying-guides/`).
  The heat pump guide stays at `/heat-pumps/buying-guide/` and is listed first in `GUIDES` (`src/lib/guide-run.ts`). Building site:
  `/commercial-hvac/` (`src/pages/bu/commercial-hvac.astro`, NRCan's staged order: equipment is replaced last).
- **The numbers:** `src/lib/guide-run.ts`. `guideRows(market)` gives one row per Canadian city (70) or US metro (26): fuel prices per GJ,
  the reference house's heat demand (same model as the planner; 1966–1980 detached, 149 m² / 1,600 sq ft), hot water for three people,
  cooling kWh × SEER, the legal minimum SEER2, and the heating most homes there have (`sys`). Helpers: `yearAt/yearBy` (a year of heat),
  `tieCop` (the COP above which a heat pump beats gas), `coolCost`, `waterCost` (heat pump water heaters include the house heat they take),
  `setbackShare`, `ventilation` (code or ASHRAE 62.2 airflow, heat carried out, heat recovered, fan watts), `yearOfWatts`, `rebatesFor`
  (open `hpwh` and `thermostat` rebates from the calculators' data, amounts built from `kind/rate/cap/pct`), `spread/spreadWords/rangeWords/count`.
  `hubLines()` gives each guide's headline figure for the hub cards. Every sentence with a number is built from these; don't type one in.
- **Standards and guidance:** `src/data/guides/facts.json` (`checked`, a `sources` map, and the constants each guide quotes: AFUE levels and
  the US 95% rule's status, SEER2 minimums and ENERGY STAR levels, the MERV table, ventilation rates and HRV minimums, boiler rules, EPA's
  duct-cleaning figures, the 15- and 12-year horizons used for "worth paying extra"). `tools/picks/check.mjs` warns at 90 days and fails
  the build at 180, like the picks. Installed prices: Canada furnace and water heaters from FurnacePrices.ca (still the weak spot), Canada
  AC from HomeStars, US furnace/AC/boiler from the EIA's 2023 equipment-cost report (2022 dollars). **Where we hold no price source (heat
  pump water heaters, HRVs, US water heaters) the guide gives "what it is worth paying extra" instead of a price.**
- **Tables:** `PlaceTable.astro` takes `rows` and `cols` (functions of a row). It leads with the largest city per province (Canada) or the
  ten largest metros (US) and folds every other place into a `<details class="g-all">`, so phones get a short table and the page still
  carries all 70 or 26 local figures. `GuideList.astro` is the "More buying guides" block at the foot of each guide.
- **US spelling:** the guides are written once. `GuideShell` renders its slots to strings and, on the US site, runs `usSpellHtml`
  (`src/lib/us/spell.ts`: mold, liters, meters, color, odor, vapor…) over text nodes only; FAQ text goes through `usSpell`. Units still
  need a conditional in the guide (°C/°F, litres/gallons).
- **Findings on 2026-11-13 (the pages say them straight):** 95%→98% furnace saves $15–$80 a year in Canada, $0–$50 in the US; a SEER2 18
  air conditioner saves $5–$70 a year over the minimum in Canada, $35–$265 in the US; gas tankless is the cheapest water heater to run in
  every Canadian city with gas, and a heat pump water heater beats an electric tank everywhere; an HRV's recovered heat less its fan power
  runs from −$30 to +$40 a year where most homes heat with gas and $130–$1,200 where they heat with baseboards (it comes out ahead in 6 of
  26 US metros); a condensing boiler is worth a further $30–$180 a year in Canada when the return water is cool enough to condense.
- **Wiring:** Canada: a fourth "Buying guides" column in the Learn menu. US: a new top-level menu labelled **"Guides"** (not "Buying
  guides": six items must fit the bar from 1141px; the longer label overflowed up to about 1225px). Footer links on all three sites, a third
  card on the heat pump hub, guide buttons first under "Related" on the matching `/learn/` pages, a line on the air purifier and air
  quality monitor product pages, and a link from `/audit-levels/` on the building site.
- **Gotchas:** an Astro table row that mixes `<strong>` and template-literal expressions once emitted a stray `<strong>` after `</table>`
  (everything below went bold): build such tables from an array with `set:html` for the rich cell, as the furnace guide's first table does.
  One direct quote only (the EPA's duct-cleaning sentence); the rest of the guidance is paraphrased with the source at the foot.
- **Not done:** model picks for furnaces, air conditioners, boilers, thermostats and HRVs (needs certified-model lists; data.energystar.gov
  is blocked here); French versions under `/fr/`; per-province pages for each guide (the place tables carry the local numbers for now); a
  quote form on the furnace, AC and boiler guides (Dave's call: it changes what the referral partner receives).

## From another conversation: selling do-it-yourself heat pumps (2026-11-13, a plan only; nothing built in this repo yet)
Dave asked another chat for a plan to sell install-it-yourself heat pumps through audityourhome.ca. It is the Claude Doc "Selling DIY heat
pumps through AuditYourHome.ca: plan" (claude.ai/artifact/DKd9dRFvhy2SBwAeGVPtgM). Read it before touching the do-it-yourself picks.
- **Its recommendation:** referral first (Kanartic, made in Québec, and MRCOOL DIY through its Canadian distributor Acclimatic), framed as
  "you mount it, licensed trades finish it"; take orders on the site only after referrals prove demand (its gates: 300 outbound clicks or
  10 tracked sales in 60 days, then 10 sales a month and a workable dealer margin).
- **Its rule for copy: never publish "no professional needed" for Canada.** Québec requires a licensed electrical contractor, refrigerant
  work is certified-trade work everywhere, and BC's safety authority says retail availability doesn't mean a unit can be self-installed.
  A fully self-installed unit loses the main rebates; Kanartic says an RBQ-licensed commissioning visit keeps LogisVert (LogisVert said
  no in writing on 2026-12-02: see the last point of this section), and LogisVert needs a unit bought from a Québec retailer.
- **Our copy now follows that rule (fixed 2026-11-15, Dave: "yes - fix and then push").** The wording lives in `src/lib/picks.ts`:
  `diyWho(market, lang)` is the line on every do-it-yourself card ("You buy the kit and mount it; an electrician wires it and a
  refrigeration technician starts it." in Canada; the US line keeps to the electrician and the circuit), `diyRules(market)` is the first
  watch-out on the zone pages and the body of the buying guide's "Can I install a heat pump myself?" answer (Québec: an electrical
  contractor even in a house you own, and a certificate for refrigerant; BC: an electrical permit for every heat pump, and retail sale
  doesn't mean self-install), and `DIY_RULES_SOURCES` (CMEQ, quebec.ca's halocarbon qualification page, Technical Safety BC) with
  `DIY_RULES_CHECKED` print under the Canadian zone pages and the guide ("Rules for installing one yourself" in "What was checked when").
  The slot's short label is "Pre-charged lines you mount yourself; licensed trades finish it". Nothing on the Canadian site says the
  warranty or the install "holds without a contractor" any more; keep it that way.
- **Its Phase 1 is work for this repo:** an "Install it yourself" section on the .ca site (the Best do-it-yourself picks with buy links and
  the affiliate disclosure, a per-province "what you do / what the electrician does / what the commissioning technician does", a
  DIY-against-rebate calculator, French versions for Québec, outbound click events in GA4, keys only).
- **Outreach on 2026-11-13 (from dave@clickshift.ca):** Acclimatic, Klimaire and Hydro-Québec's LogisVert desk by email, Kanartic through its
  contact form. No replies by the evening of the 13th. With Dave: a FlexOffers publisher account for Senville's Canadian programme, and
  the RBQ question (its form needs a phone number; the text is a Gmail draft).
- **LogisVert answered on 2026-12-02 (read 2026-12-04), and Kanartic's claim does not hold.** In writing, from the program's customer
  service (info@logisvert.ca): (1) a heat pump the owner mounts is not eligible, even when a company with the right RBQ licences then
  checks the connections, opens the valves and starts it; the licensed company has to do the installation, and a commissioning invoice
  is not enough; (2) the invoice has to show the owner's contact details, the address of the work, the company's name and RBQ licence
  number, the date, and a description of the unit and of the work; there is no minimum amount; (3) the unit has to be bought from a
  retailer with a Québec address, in a store or online, so an Ontario-only distributor that ships to Québec does not qualify. **The site
  says so since 2026-12-04:** a sentence in `diyRules('ca')`, a fourth entry in `DIY_RULES_SOURCES` (an email, labelled as one), and the
  cards' rebate line adds "even when a licensed company then starts it up" when the program is LogisVert (`TopPicks.astro`, both
  languages). For the selling plan: in Québec a do-it-yourself kit is sold without LogisVert, whoever commissions it.

## Thin content and affiliate links: the plan and the publishing gate (plan 2026-11-15; Dave approved all seven decisions on 2026-11-16)
Dave's location guide Pecker & Jay ran into thin-content and affiliate trouble and had to move domains; he asked for a plan to keep the
three audit sites clear of the same. It is the Claude Doc "Keeping the audit sites clear of thin-content and affiliate problems: plan"
(claude.ai/artifact/SwT317jHDMUAQhfKAfzQPr). Read it before adding any page-per-place set or any affiliate or referral link.
- **Nothing is wrong today (Search Console, read 2026-11-15):** no manual actions on any site; audityourhome.ca about 1,390 pages indexed
  and 1 "Crawled – currently not indexed"; audityourhome.com about 3,190 indexed and 4 (its 395 "duplicate" pages are the old `/ca/`
  addresses); audityourbuilding.com still processing. **The properties exist** (the "still Dave's: Search Console" lines further down are
  out of date): `sc-domain:audityourhome.ca`, and URL-prefix properties for `https://audityourhome.com/` and `https://audityourbuilding.com/`.
- **Where the exposure is:** not the affiliate links (46 links on 12 product pages, all `rel="nofollow sponsored noopener"`, disclosure
  above the first merchant link on every page) but the city grid: 1,330 of .ca's 1,957 indexable pages (15 services × 70 cities, 4
  calculators × 70) and 70 of the building site's 86. With place names and numbers blanked, a service-in-a-city page shares about 98% of
  its wording with its siblings; its local facts are real but short.
- **The measure:** "words only that page has" = words in sentences on no other place's page of the set and on none of that place's
  other pages (name blanked, numbers kept). `npm run gate` (= `node tools/thin/gate.mjs --sets`) prints it for every set. **The plan's
  first table overstated it** (its script left names like "St. Catharines" and "Strathcona County" unblanked, which pushed sentences
  every page shares under the 90% line); the gate blanks names properly and the plan doc was corrected on 2026-11-16. Medians now:
  calculators 350–1,506 words (energy costs 665), home energy audit 395, asbestos 298, radon 257, energy bill 237, CO 230, well water
  221, heat loss 205, thermal imaging 153, ventilation 148, duct leakage 146, mold 139, blower door 138, attic insulation 86, combustion
  safety 66, lead paint 55; 429 of 1,050 service-in-a-city pages under 150 before the fold.
- **What the searches say (.com property, Aug 24–Nov 13, where these pages lived until Nov 2):** 338 clicks in all; the energy-cost
  calculator's city pages brought 88 of them at an average position of 8; service-city pages 102; four service sets (duct leakage,
  ventilation, attic insulation, combustion safety) brought 5 between them. A place page earns its keep when the answer changes with the place.
- **Folded (decision 1):** the city pages for duct leakage testing, ventilation assessment, attic insulation inspection and combustion
  safety test (280 pages) carry `noindex` and are out of the sitemap; they stay up and linked, and the four national service pages stay
  indexed. The list is `folded` in `src/data/index-policy.json`; `src/pages/ca/services/[service]/[city].astro` reads it
  (`indexable={!folded}`) and postbuild's sitemap already lists indexable pages only. .ca: 1,677 indexable pages, city grids 62.6%.
- **The publishing gate (decisions 2 to 4):** `tools/thin/gate.mjs` runs last in `npm run build` over the three built sites. Rules and
  exceptions live in `src/data/index-policy.json` (change them only with Dave's OK): (1) 150 words of its own for every indexable page
  in a page-per-place set (`sets` of type `grid` or `place`), unless its kind is `folded` or has a `pending` exception with an end
  date; (2) a page type with 12 or more indexable pages that `sets` doesn't list is a breach, so **a new set ships noindex and is listed
  once it passes**; (3) an indexable page under 250 words needs a reason in `thinOk`; (4) affiliate links only on the page types in
  `affiliate.allowed` (`/products/*/` today), marked `rel="sponsored"`, with the disclosure above the first one; (5) the city grids'
  share of indexable pages may not pass `repeatShareMax` (.ca 63%, building site 82%); (6) folded pages really are noindex and nothing
  noindex is in a sitemap. A place whose name isn't found on its own page is reported: add how it is written to `alias`.
  **It warns until `enforceFrom` (2026-11-30) and fails the build from then on.** `THIN_GATE=warn npm run build` is the override for
  an urgent deploy, with Dave's OK. `--pages` lists every page that breaks a rule.
- **Closed on 2026-11-28 (both deadlines):** the 25 pages that would have failed from 2026-11-30 (carbon monoxide, energy bill and
  heat loss city pages, and 11 `/areas/*/mold-testing/` pages) and the 114 short pages in the `pending` sets (mould, blower door,
  thermal imaging) now pass, through the computed sections below. The gate reports "clean"; the only pages under 150 words of their
  own are the 70 lead paint pages on Dave's standing exception. The three `pending` entries in the policy are no longer needed and
  lapse on 2026-12-15 by themselves; removing them sooner is a policy change, so ask Dave first.
- **Computed local sections (`src/lib/local-figures.ts`, 2026-11-28):** the earlier finding still holds that the city records have no
  unused local facts, so these sections are built from the calculators' data instead: each city's ECCC 1981–2010 normals (January and
  July means, nights below −10°C and −20°C), its design temperature and its energy prices, run through the planner's typical-house
  model at build time. One section per service, added by the two templates after a named section (`after`), with its own sources
  and sometimes one more question for the FAQ markup:
  heat loss = "A scale check" (yearly heat need, a design-day heat loss in kW and BTU/h for three house ages at the building code's
  22°C indoors, how rare the design day is); energy bills = "What a year of energy costs a typical house" (two heating systems, hot
  water, cooling, the average price against the price of one more unit, and a plain statement where the price is a provincial
  stand-in, such as Toronto Hydro's for London); carbon monoxide = "When the risk peaks" (cold nights; where Statistics Canada
  publishes only electric shares, what that means for CO); mould, cities and areas = "Winter humidity: where condensation starts"
  (the humidity a clear and a low-e double-glazed window can take at the January average and on the design day, after the CMHC
  rule, as `health.json` asks); blower door = "What the leaks cost" (NRCan's 25% of heat loss in dollars, and the calculators' air
  sealing saving); thermal imaging = "The temperature difference you can count on". Medians after: energy bills 484, heat loss 390,
  carbon monoxide 304, mould 251 (areas 278), blower door 227, thermal imaging 220.
  **Rules for that file:** never type a figure; a block must not reuse a sentence another service's block uses for the same city
  (the gate counts a sentence on two of a city's pages as the city's shared block); headings and FAQ text take the plain place name
  and HTML takes the escaped one; no possessive of a place name ("St. John's's"). Try a change with a scratch bundle
  (esbuild, as `scripts/test-calc.mjs` does) before a four-minute build.
- **The area pages** (`/areas/<area>/<service>/`, 15 Ontario and BC areas × 6 services, 90 pages) are a third grid the plan's count
  left out. They hold more of their own (well water 854 words, home energy audit 657, radon 530) and they rank: 24 clicks and about
  16,500 impressions in the 12 weeks. Their local detail (the health unit, the towns with bottle pick-up) is the model for the city pages.
- **Standing rules (decisions 3 and 4):** no new page-per-city set; a new place page is provincial unless a fact on it changes by city;
  the per-province buying guides wait for search demand; **no affiliate or referral link on a place page** (city, province, metro,
  zone, area), so the do-it-yourself heat pump buy links go only in the "Install it yourself" section and its product pages, whose
  paths then get added to `affiliate.allowed` and whose hosts to `affiliate.links`.
- **Weekly Search Console check (decision 6):** the scheduled task "Audit sites: weekly Search Console check" reads the three
  properties in Dave's Chrome each Monday, adds a row to the "Weekly readings" table at the foot of the plan doc, and notifies him
  only when a trip wire in the plan's Monitoring section is crossed. **The gate in the new-site skill (decision 7)** was proposed to
  Dave as a skill update on 2026-11-16; it is his to save.
- **What ranks, and the plan to strengthen it:** the Claude Doc "What ranks today on the audit sites: plan to strengthen and
  fact-check it" (claude.ai/artifact/NLdkFr2wFwZPfwQchdMVR7), written 2026-11-16 from Search Console and a first accuracy pass.
- **Dave's answers on the ranking plan (2026-11-16):** start all four pieces of work (Ontario electricity prices; the well water
  pages, naming public bodies only: health units and provincial labs, no private labs; the 25 pages just under the gate's line; a title
  and description test on the Toronto, Montreal and Winnipeg energy cost calculators only). **Lead paint city pages stay indexed** on a
  standing exception (`accepted` in the policy, review 2027-02-15: the gate prints a note when a review date passes, never a failure).
  A monthly price check as a scheduled task: yes. Deploy all three sites once he has pushed (his OK covered the seven commits through
  `b04a269`; anything later needs its own OK).
- **Prices re-read on 2026-11-16** (`src/data/calc/prices.json`): Ontario electricity from the OEB's November 1, 2026 prices (time of
  use 9.1 / 14.6 / 18.9 c, average 11.854 c at the OEB's 64/18/18 weights) and the Ontario Electricity Rebate of 15.7% (net factor
  1 + 0.13 − 0.157 = 0.973): Toronto Hydro 0.188 → 0.195 all-in and 0.144 → 0.147 for one more kWh, Hydro Ottawa 0.178 → 0.184 and
  0.142 → 0.145; delivery and regulatory charges as read on October 8. Manitoba Hydro gas from its November 1 rates (5.88 c commodity,
  15.71 c delivery): 0.313 → 0.304 all-in, 0.236 → 0.227. Confirmed unchanged the same day: Nova Scotia Power's 19.128 c energy
  charge, Manitoba Hydro's 9.970 c, and that Hydro-Québec's 2025 comparison is still the latest edition.
- **How a later re-read is recorded:** the record gets `checked` (and `tariffDate` when `allInCurrentTariff` was rebuilt), its basis
  text is rewritten with the new components, and a line goes in the file's `updates` list (`date`, `label`, `provinces`, `what`). The
  global `asOf` moves only when every record has been re-read. Pages then say so by themselves: `pricesCheckedWords(rp)`
  (`src/lib/calc/data.ts`) prints "October 8, 2026 (electricity November 16, 2026)" on a city's calculators, the appliance calculator
  uses `rp.elecAsOf`, and `PRICE_UPDATES` adds the update lines to "What was checked when" on the Canadian guides, the heat pump guide
  and the heat pump vs gas page. The arithmetic for each record is spelled out in its basis text: redo it from there, never by eye.
- **Monthly price check:** the scheduled task "Audit sites: monthly energy price check" (the 2nd of each month, 8:24 Eastern, cloud
  only) clones the public repo, reads every electricity and gas record's sources and reports what changed. It changes nothing. Known
  dates: Alberta's Rate of Last Resort ends 2026-12-31; Enbridge's next quarterly reset and Nova Scotia Power's approved step are
  2027-01-01; Manitoba Hydro gas resets 2027-02-01; SaskPower plans an increase 2027-02-01.

## Brand buyer's guides (2026-12-08; Dave: "stand alone pages for each of these companies ... Start by build one exceptional guide")
Dave pasted the Brand Name filter of NRCan's National Heat Pump Rebate list (331 names with pairing counts) and asked for a page per
company that compares its heat pumps and guides a buying decision: one exceptional guide first, pushed live for his review, then the rest
in batches, then interlinked across the site. He also asked (same day) for a landing page, once the guides are done, listing every
company as eligible for the National Heat Pump Rebate, linked to NRCan's list, with the individual models matching what is eligible today.
- **How it is built:** a guide is a layer on the existing brand page, not a second page. `src/data/heatpumps/guides/<slug>.json` (one
  hand-researched file per brand, `market: 'ca'`) is loaded by `src/lib/brand-guides.ts` (`guideFor(market, slug)`); `BrandPage.astro`
  renders `src/components/hp/BrandGuide.astro` in five parts (`top`: verdict and which-system cards; `lineup`, which replaces the
  brands.json lines table; `cold`: the maker's capacity table with bars; `compare`: rivals on ENERGY STAR numbers plus published installed
  prices; `buy`: model-number decoder, quote checklist, FAQ). A guide page also gets its own title and description, FAQPage and Article
  JSON-LD, a byline, the guide's own strengths and watch-outs, warranty conditions, and no news list. A brand with no guide file renders
  exactly as before, and so does every US brand page. Styles: the `bg-*` rules at the end of `src/styles/hp.css`.
- **First guide: Mitsubishi Electric** (`/heat-pumps/brands/mitsubishi-electric/`), researched 2026-12-08 from Mitsubishi Electric Sales
  Canada's own pages and 2026 catalogues (the Zuba family naming, the Zuba Central table by size, the January 25, 2023 warranty statement,
  the MEQ dealer and grey-market pages) and two published Ontario price pages. Every figure is in the file's `sources`.
- **Rules for the next guides:** Canadian sources first (the brands.json research of October 19 leans on US pages); maker claims are
  labelled as the maker's; prices are someone else's published ranges with the source named, never ours; rivals are compared on the same
  ENERGY STAR numbers for every brand; no blended grade or score.
- **Ranking and recommendation layer (2026-12-08, Dave: "more of a ranking and recommendation feel ... like we have done at"
  automateyourbrokerage.com, which he called audityourbrokerage.com).** Taken from that site's pattern: ordinal placings, a
  "Best for" line on every choice, "If it does not fit", criteria written down, no scores. On a guide page: "Our verdict" with three
  placing cards (`placing` in the guide file); "Where <brand> ranks among N brands" (`brandRanks()` in `src/lib/brand-guides.ts`: its
  place on six ENERGY STAR measures against every brand with a page, ties shown, computed at build time, so never type a rank);
  "How we rank" (`howWeRank`); "Our picks, by house" (`picks`: first, second and sometimes third choice within the brand's own range,
  a watch-for line, and an "If it does not fit" rival chosen by code from the guide's `rivals`: highest typical COP at −15°C for
  ductless; for ducted, the rival whose best certified cold-climate ducted pairing keeps the most of its rated heat at −15°C); the rivals table is placed by typical COP. **A cross-brand
  "first" is only ever a computed rank on a named measure;** the verdict's placings are conditional recommendations ("first choice
  when..."), not superlatives. Mitsubishi's ranks that day: 1st best pairing, tied 27th typical COP, 12th heat held, 23rd HSPF2.
- **Batch 1 (2026-12-08, Dave: "start pushing through and publishing these"): Fujitsu, Daikin, Carrier, Gree, LG.** Leaner files than
  Mitsubishi's: `lineup`, `central`, `costs`, `decoder`, `howWeRank` and `quoteChecks` are optional (the page then keeps the
  brands.json lines table, shows the any-brand price ranges, and uses `DEFAULT_HOW_WE_RANK` and `DEFAULT_QUOTE_CHECKS`). Each file's
  comparative sentences were checked against the computed ranks before publishing (Fujitsu's typical COP is 2nd of 42, not 1st:
  **build first, read the rank tiles, then fix the prose**). Canadian facts read that day: Fujitsu 5/7, 10/10 registered in 60 days,
  12/12 through an Elite contractor; Daikin 12-year parts registered in 60 days; Carrier Canada's 27VNA1 "100% down to 0°F" and the
  Consumer Choice warranty (10-year parts, or 5-year parts plus 3-year labour); Gree's terms set by the distributor; **LG Canada's
  warranty page, now in `brands.json`** (10/10 registered; unregistered 5/10 on single wall units, 5/7 on the rest). `npm run picks`
  was not re-run, so LG stays out of the zone picks until the next run: read that diff before publishing it.
- **Live (2026-12-08, `0ae2775`, batch 1; `157568b` before it carried the ranking layer):** audityourhome.ca `6b187044f257cf54b0fd8d9f`,
  audityourhome.com `6b18704447d050bf53cac64b` (the building site was built by the same push; its ID was not read). Checked: the six
  guide pages at 375 and 1280 px on the built site (no overflow), and live: titles, FAQ markup, one GA tag each, Midea (no guide)
  unchanged, `/ca/plan/` redirects, the US LG page answers. Gate clean, `test:calc` 18 of 18, US planner 27 of 27.
- **Batch 2 (2026-12-08, Dave: "Keep going"): Midea, Bosch, Samsung, Panasonic, Napoleon, Lennox, Trane, Moovair, Senville, MrCool.**
  Sixteen of 42 brand pages now carry a guide. Written mostly from the October 19 brands.json research, with one search each for the
  three brands that had no Canadian warranty on file: **Midea** (no Canadian heat pump warranty statement found; its Quebec notice gives
  heat pumps the 6-year legal warranty), **Samsung** (no Canadian terms published; its HVAC site says registration is required),
  **Panasonic** (INTERIOS 10/10 through a certified technician, on na.panasonic.ca; nothing for the wall units). Those three pages say
  plainly what could not be read. The MrCool and Senville pages follow the do-it-yourself rule above (you mount it, licensed trades
  finish it; a self-mounted unit loses the main rebates; LogisVert's written answer). Each guide's `rivals` is its own set of five.
- **Batches 3 and 4 (2026-12-08): the remaining 26.** All 42 Canadian brand pages now carry a guide (Blueridge has no Canadian page:
  it is not sold here). These 26 were written from the October 19 brands.json research and the ENERGY STAR rows, with no new web
  reading, and say so where Canadian terms are unread (TCL, AUX, Cooper & Hunter, DuraSTAR, Hitachi, GE-Haier, Payne, the Nordyne
  names, York, Innova). Pioneer's page leads with its US-only warranty. Sister brands say whose equipment they share. A guide may
  set `h1` (families of brands), and `BrandGuide.astro` uses plural verbs for a name with a comma or " and ". **Gotcha:** two
  `{expression}`s separated by a space lose the space in Astro output; write the whole heading as one template string.
- **Live (2026-12-08, `dffd8d0`, all 42 guides; `961b4bb` before it was batch 2):** audityourhome.ca `6b18750c9432f5188ae2cce8`,
  audityourhome.com `6b18750c5e5e4de57d028b74` (the building site was rebuilt by the same pushes; its ID was not read). Checked: all
  26 new pages at 375 and 1280 px on the built site (no overflow), every guide page answering live with its rank tiles, plural
  headings, the home page, `/ca/plan/` redirecting and a US brand page. Gate clean, `test:calc` 18 of 18, US planner 27 of 27.
- **Rebate-eligible brands page and interlinking (2026-12-08, later):** `/heat-pumps/rebate-eligible-brands/` (Canada only;
  `RebateBrandsPage.astro`) lists all 331 names from `nhpr-brands.json` with pairing counts, a filter, how to check an exact model,
  a button to NRCan's list and our guide where one covers the name (`nhprBrands()` matches NRCan's spellings through
  `tools/heatpumps/brand-map.json` plus `NHPR_ALIASES`: 102 names, 86% of pairings). **It deliberately shows no model rows:** they
  are NRCan's, they change, and we could not read them; every row links to NRCan's list instead. If Dave supplies the list's CSV,
  add per-brand model tables then. Links in: the hub's rebate note, the CA directory (now headed "Brand buyer's guides"), the
  buying guide's new "Brand by brand" section, the federal rebate program page, and each guide's rebate paragraph. English
  Canadian pick cards now link "Our <brand> buyer's guide" (`TopPicks.astro`), which reaches the zone, province and hub pages.
  Live from `956b91c`: audityourhome.ca `6b1876bf32c846a61cdbd69c` (the other two sites were rebuilt by the same push; IDs not read).
  Checked live: the page (331 rows, in the sitemap, one GA tag, indexable), the links on the hub, directory, buying guide, program
  page, a zone page and a brand guide; audityourhome.com redirects the address to .ca. Built pages checked at 375 and 1280 px.
- **Still to do:** a Canadian-source pass on the batch 3 and 4 guides (warranty certificates, Canadian product pages, published
  prices), and brand-specific capacity tables and decoders where makers publish them. The interlinking and the rebate page are done (below).
  Done 2026-12-15: `lineup` tables (series, model families, sizes, cold rating, efficiency, each from the maker's own Canadian page,
  catalogue or spec sheet, listed in the guide's sources) for Fujitsu, Bosch, Daikin, Napoleon and Gree, and `decoder` sections
  for Fujitsu, Bosch and Daikin. Napoleon and Gree publish no model-number key, so they have none. Gree's Pular line is on Gree's
  US site only and is left out of its Canadian table. Still open: the other 36 guides' lineups and decoders.
- **NRCan's National Heat Pump Rebate list:** `src/data/heatpumps/nhpr-brands.json` holds the brand names and pairing counts read from the
  list page's Brand Name filter on 2026-12-08 (179,620 pairings: 163,692 cold-climate air source, 15,928 ground source).
  `nhprPairings(names)` matches a brand's ENERGY STAR names against it. **The model rows themselves are not in the repo yet:** the page's
  data service could not be queried from the cloud workspace (the request was refused, and it must not be routed around). The list page
  has a "Download all (CSV)" button; a model-level page needs that file, downloaded in a browser.
- **Live (2026-12-08, `b0b2be0`, pushed to `main`):** audityourhome.ca `6b186a410f10e387d57684b7`, audityourhome.com
  `6b186a41a28031e8d8e8e0ca`, audityourbuilding.com `6b186a416bb2864bdd43aac5`. Checked: the guide page at 375 and 1280 px on the
  built site (no overflow), live title, canonical, one GA tag, FAQPage markup; `/ca/plan/` redirects, `/geo.json` answers, the Daikin
  page and the US Mitsubishi page unchanged, both .ca forms still listed. Build and gate clean, `test:calc` 18 of 18, US planner 27 of 27.
  **Waiting on Dave's review of the first guide before any batch.**
- **The search note still stands:** "add no new page sets" (State 2026-12-04). Guides upgrade pages that already exist; names on NRCan's
  list with no brand page are a new set and would ship noindex under the publishing gate until Dave decides otherwise.

## Directional blocks and US brand guides (2026-12-08, later; Dave: "be more directional in terms of telling people what to do")
- **"What we'd do, in order"** (`src/components/WhatToDo.astro`, steps from `src/lib/next-steps.ts`): four numbered steps with one
  link each, at the top of every Canadian city page (`cityNextSteps`) and province page (`provinceNextSteps`). Steps are built from
  `bookingFor()` (a province with `optional: true` is told to skip the evaluation unless it wants the numbers). Never type a price
  or a deadline into a step. Next templates in line: test pages, program pages, service-in-a-city pages (mind the gate: a sentence
  shared across a city's pages counts as the city's shared block).
- **"How to choose in <area>"** on the 12 Ontario `/find/<area>/` pages (`providerChoices()`): sorted by what the reader is doing
  (claiming Home Renovation Savings, wanting a price up front, a non-profit, or not choosing). **Approved companies are not ranked:**
  none publishes a price. The "rather not choose" card names Energy Werx as the company that gets Ontario form requests and says it
  pays us nothing; change that sentence the day a partner pays or the routing in `partners.mjs` changes.
- **US brand guides:** the guide layer now works on audityourhome.com (`BrandGuide.astro` and `brandRanks()` print 5°F, "the US" and
  no NRCan link there; the cost table takes the US source's average and upper figure through `rangeOf()`). A US guide is a file
  `src/data/heatpumps/guides/us.<slug>.json` with `market: "us"`, and must carry its own `howWeRank` and `quoteChecks` (the defaults
  are Canadian). First: Mitsubishi Electric, from the US warranty statement on file and METUS pages. Batch 1 the same day:
  Fujitsu, Daikin, Carrier, Gree, LG, written from the US facts in `brands.json` (October 19 research) with no new reading, and checked
  against their computed US ranks. **All 43 US brand pages carry a guide since 2026-12-09** (batches 2 to 4, Dave: "yes - sounds good" to
  writing from the facts on file and reading fresh only where US terms were missing). US warranty terms were read that day and added to
  `brands.json` for Hitachi (official page via search: 5/7, 10/10 free if registered in 60 days), Panasonic (an undated PAPANA
  statement on a seller's file host: 5/7), AUX (Best Houseware's AUX USA warranty: 1-year parts, 5 compressor), TCL (a spec-sheet line:
  5/7, 10 with registration in 60 days), Cooper & Hunter (the C&H distributor statement on a Home Depot listing: 5/7) and DuraSTAR
  (units made from November 2024: 7 years on parts, 10 registered in 90 days). Innova's US terms still could not be read. `npm run
  picks` was not re-run, so these brands stay out of the zone picks until the next run: read that diff first. A guide may set `short`
  (and `plural`) to name a family briefly in its sections and on the brand page ("ICP", "Innovair and Stelpro", "Frigidaire, Maytag and
  Gibson", "Innova"), so names not sold in that market (KeepRite, Dettson, Ouellet) stay off the US page. Fixed the same day: the cost
  table's caption said "in Ontario" on US pages, and "What a Amana system" now reads "an" before a vowel or LG. Innova ranks last on
  most measures because it has no outdoor unit; its guide uses its own `howWeRank` and says so.
- **Live (2026-12-09, `011aea3`, all 43 US guides; `56349ce` before it was batch 2):** audityourhome.ca `6b19a64f0ec0d052dfc8674a`,
  audityourhome.com `6b19a64f0ea4febf39fb5c68`, audityourbuilding.com `6b19a64f011bdc7c8c1c533f`. Checked: all 43 US guide pages on the
  built site at 375 px (no overflow) and live (verdict present, one GA tag, no "in Ontario"), the Canadian Innova and Amana pages,
  `/ca/plan/` redirecting. Gate clean, `test:calc` 18 of 18, US planner 27 of 27.
- **US eligibility lists:** there is no national list (Section 25C ended for installs after December 31, 2025). The plan is the
  Claude Doc "US heat pump eligibility lists and brand guides: plan for audityourhome.com"
  (claude.ai/artifact/Qps4ATe3y8YZY3SPZAY7Bf): ENERGY STAR for the federally funded state rebates, NEEP's cold-climate list in NY, VT
  and WA, own lists in MA and ME (spreadsheets Dave is to download), a search tool in CA. Its sources were read as search results
  only: re-read each page before a figure goes on the site.

## Canadian warranty terms, second pass (2026-12-14, `d34c0d3`)
Portfolio-hq order `2026-12-09-audityourhome-canadian-warranties` (finishing the December 9 ChatGPT review item). Each read that day
at the maker's or a Canadian distributor's own document; `brands.json` `ca` entries and the guides' warranty wording follow.
- **Added:** Payne (39004PA001, 01/2020, USA or Canada: 10 years parts with compressor and coil if registered in 90 days, else 5);
  AUX (AUX Cloud Commerce USA v2.04, US, territories and Canada: 5/7, 12/12 registered in 60 days); TCL (TCL HVAC Canada Elite
  series spec sheet: 5/7, 10 years registered in 60 days, split not stated); York (HMH7 only: The Master Group's Canadian brochure
  07/2021, 10/10 registered in 90 days; the guide says other models are unread); Innova (Canadian terms updated 2026-01-28: 5 parts,
  10 compressor from certification; labour only on sites of 10+ units).
- **Still unread for Canada:** Hitachi (Canadian brochure numbers not legible), DuraSTAR (warranty PDF not fetchable), the Nordyne
  brands (Frigidaire's page names Quebec; no brand page says Canada is covered). AUX's US entry (Best Houseware, 1/5) disagrees with
  the v2.04 document and was left for a separate decision.
- **Quebec:** every Canadian brand page's warranty section notes the 6-year legal warranty of good working order for heat pumps and
  air conditioners bought or leased new since October 5, 2026 (OPC page updated October 19, 2026). Not on .com.
- **No picks run:** York, TCL, Innova, Payne and AUX can compete from the next `npm run picks`, whose diff needs its own review.
- **Checked:** build and gate clean, `test:calc` 18 of 18, US planner 27 of 27, `check_html_attrs` OK on the three sites; no
  headless browser here, so the 375/1280 pass was read from the built HTML (one h1, one GA tag, no new scripts or wide elements);
  sitemap drift not run (the live hosts are not reachable from this session). **Live** (deploys ready 2026-12-14 21:31 UTC):
  .ca `6b205f9bfbc43249d5742742`, .com `6b205f9ba735b7b01f329b0d`, building `6b205f9ba735b7b01f329b08`; the six changed .ca brand
  pages (aux, payne, innova, tcl, york, nortek-brands) load with the new text; .com aux unchanged, no Quebec note.

## Heat pump warranty fixes from ChatGPT's release re-check (2026-12-14)
- **Checked at the maker's source before changing:** AUX (ca.auxair.com/warranty, us.auxair.com/warranty and AUX Air USA's v2.0
  policy revised 2026-10-27: listed models only, 5/7, 12/12 registered in 60 days, not required where law prohibits; dealer locator
  at ca.auxair.com/dealer-locator), TCL (Canada Elite sheet: 5/7 or 10 years registered, split not stated; US Advantage 2025 sheet on
  TCL's Shopify CDN: 10/10 residential, no registration stated; US Multi Match sheet: 5/7 or 10 registered, split not stated; TCL's US
  store page for Advantage shows a "1-Year Warranty" line, noted on the page), York (HMH7 Canada manual: 90 days from installation for
  a replacement or from closing for a new home, original purchaser, not transferable).
- **Changed:** AUX US is now AUX Air USA's terms (12/12 registered), with Best Houseware's 1/5 named as the terms for units it sells;
  the "no official North American AUX site/distributor" wording is gone; AUX `soldIn.ca` is true (AUX Canada's warranty page). TCL
  Canada shows "10 years once registered (split not stated)"; TCL US "Up to 10-year parts and compressor, by series". York Canada
  shows "(HMH7 only)" with the closing-date and original-purchaser rules. Innova US now reads "Terms could not be read".
- **New fields on a warranty:** `headline` overrides `warrantyHeadline()`, and `years` holds a registered length the maker gives
  without a parts/compressor split (counted by the picks gate, `build_heatpumps.py` and the "not eligible yet" list).
  `headline` is in `KEEP` in `src/lib/us/clean.ts`, because `cleanNote` dropped "could not be read".
- **Did not hold up:** ChatGPT's claim that Innova's AIO certificate covers the US. Section 1 says AIO units bought and installed
  within Canada, so the US entry stays unread. The five "Canadian terms missing on .com" rows are by design.
- **No picks run** (AUX US now has terms on file and can compete from the next `npm run picks`).
- **Checked:** build and publishing gate clean, `test:calc` 18 of 18, US planner 27 of 27. **Deployed 2026-12-14 from `31cca5e`** (contains `dd3da9e`) with Dave's OK in the chat ("Publish all four"), Netlify MCP uploads, building first: building `6b206ef0e8029a5ccd4d71a2` (published 22:35 UTC), .ca `6b206f463bee7335e69626d2` (22:38), .com `6b206ffc71ec4acf4235f651` (22:40); all three `ready`, no errors, redirects and functions deployed. The built `dist-ca`/`dist-us` hold the new wording (TCL "split not stated", York "HMH7 only", AUX "Best Houseware", Innova US "Terms could not be read"). The live URLs could not be fetched from that session (its network blocks the three domains), so the live check of the brand pages is still to do from a browser.

## Planner results: one main button at the top (2026-12-15, `2a9ae98`; Dave: "Start the fixes", then "Just push stuff live through Claude")

- US and Canadian plan results now open with one main button beside Edit answers: `#headBookBtn`. It copies the sticky bar's
  label and link (`syncHeadBook()` in `src/lib/us/plan-client.ts` and in `src/pages/ca/plan/index.astro`), so the two never disagree.
- On phones (760px and under) the head button is hidden because the sticky bar carries the same action.
- The "Your next 3 steps" card's own button is now a ghost button, so the page has one filled main button.
- Deploys (Git-linked build of `2a9ae98`): .com `6b208ac77f4bfbb50a8dbf30`, .ca `6b208ac7c7fddf59fbdaf5c4`,
  building `6b208ac7a1956c4d9faa5061`. Checked live at 1280 and 500 px: Chicago 60614 on .com shows "Find a certified auditor" at the top,
  Ottawa K1S on .ca shows "Get matched with a registered energy advisor"; on phone only the sticky bar shows it.

## US planner: which gas company (2026-12-15, `e424da5`; Dave: "Start the fixes", then "Yes" to installing packages to test it)
- **The problem (core sites review, 2026-12-14):** a Chicago home at ZIP 60614 was shown Nicor Gas rebates, but the city is served by
  Peoples Gas. The planner only asked for the electric utility, so gas-only programs were never filtered.
- **Changed:** `gasUtilitiesFor()` in `src/lib/us/plan-payload.ts` lists each metro's gas-only utilities; a state asks
  "Who sends your gas bill? (optional)" when two or more of them run programs there (today Illinois for Chicago, and Florida for
  Miami: Peoples Gas vs Florida City Gas). Audit and rebate records carry `gu`; `plan-client.ts` hides a gas program when the visitor
  names another gas company, says "For Nicor Gas customers" when the answer is unknown, and names what was left out.
  `utilities.gasByZip3` in a metro file preselects a company by ZIP prefix (Chicago: `606` = Peoples Gas only; 600, 607 and 608 mix
  companies, so they start unanswered, per USPS L006). A new ZIP replaces a ZIP-made preselection but never the visitor's own pick.
  The Peoples Gas / North Shore Gas rebate is now named "(insulation, air sealing and HVAC)": "weatherization" in its name made the
  planner treat it as income-qualified. ComEd programs and the joint assessment are tied to ComEd only, so the gas answer never hides them.
- **Checked:** `npm ci`, US planner 27 of 27, `test:calc` 18 of 18, build and publishing gate clean; a separate checker agent's three
  findings fixed before the push. **Live** (Git-linked builds of `e424da5`, published 2026-12-15 about 00:27 UTC): .com
  `6b2088d048317a055dbfc798`, .ca `6b2088d0ad6482cb6b48ee21`, building `6b2088d05c6f466395189fa0`, all `ready`. In a browser at
  1280 and 500 px: 60614 starts at Peoples Gas and leaves out the Nicor rebates; 60540 starts unanswered and labels Nicor and
  Peoples rebates by customer; one h1, no sideways scroll.

## Fact fixes from the December 9 review (2026-12-09, `5a7c4f7`)
Two portfolio-hq work orders (rebates; heat pump facts), every item read at its source that day before anything changed.
- **Energy cost calculators: no rebate is subtracted by default** (`rebateId: 'none'` in `energyDefaults`). 49 of 70 city pages
  used to count the smallest eligible rebate in the payback (Montreal's $3,600 LogisVert, sized on nominal tons, while LogisVert
  pays on the certified unit's heating output at −8°C). The switch panel now shows "Possible rebate, not counted" with the payback
  if it is paid; "Count the smallest possible rebate" is the visitor's choice. No decision to deduct by default was on record.
- **Federal heat pump rebate:** no page promises it can be combined with provincial rebates. The canada.ca program page (modified
  November 20, 2026) says nothing on combining and that its parameters are still being finalized. EN and FR.
- **BC CleanBC Energy Savings Program: paused** (betterhomesbc.ca/income-qualified: not accepting new applications; province-funded
  rebates paused; BC Hydro and FortisBC rebates continue). New program status `paused` (chips on program, city, area, service and
  province pages; left out of the planner and the issue pages); the $13,000 maximum is gone from every new-project figure; place
  pages regenerated. The northern BC heat pump rebates were checked later the same day (see "Follow-ups" below): paused.
- **NL Oil to Electric:** 180 days from pre-approval to install, remove the tank and send the documents (takechargenl.ca), not 365.
- **Ontario assessment stream:** confirmed later the same day from the official PDFs (see "Follow-ups" below).
- **Federal list wording** (canada.ca "How products are listed under the National Heat Pump Rebate", modified 2026-11-13): counts
  are list records (each carries a model status), not pairings; 331 entries are 330 names (GENERALLUX STAR appears twice); a model
  removed after purchase or installation stays eligible; multi-split indoor units need not be listed one by one; a coil-only
  system's furnace is not in the listed combination; the list also needs SEER2 ≥ 15.2 and HSPF2 (Region V) ≥ 6.6. The claim that
  LG's 252 records are 147 active and 105 archived could not be read (the list page loads empty here).
- **Brand guides corrected** (CA, and US where the same claim appeared): Daikin FIT (1-ton keeps 11,000 of 12,000 BTU/h at −15°C,
  AHRI 218189010); Fujitsu (top ducted entries are Rheem-built single-package units); LG (best ducted pairings 83% to 100%;
  listing and cold output are separate checks); Carrier (Performance 19 VS, AHRI 217914935, is Cold Climate; four in ten pairings
  are not cold-climate, not "most"); Bosch (Edge Max 100% at 5°F; most Climate 5000 pairings Cold Climate, Max Performance to
  −30°C); Mitsubishi (MXZ-2D20 two heads, 3D24 and 3D30 two or three; HZ not required, MUZ-GX09NL is Cold Climate; the two
  nominal 48,000 Zuba Central pairings give 52,000 of 60,000; registration by the original owner or a MESCA Authorized Contractor
  within 90 days, Quebec exempt; the any-brand price rows are Canada-wide). `ModelTable` now computes "of rated" from the two
  capacities (the stored ratio double-rounded: Carrier showed 50%, 110%, 53% for 49%, 109%, 52%) and labels heat and cooling
  apart (FX09 and GX09 are 9,000 BTU/h cooling). Every guide carries "Size before brand" (room-by-room heat loss) above its ranks.
- **Live:** audityourhome.ca `6b19bd7e0ed75d67f6c5f08e`, audityourhome.com `6b19bd7e075c5d633c7faf17`, audityourbuilding.com
  `6b19bd7e85dee5fe9c195ed2`. Checked live at 375 and 1280: the Montreal calculator, the Mitsubishi, Carrier and Bosch guides, the
  rebate-eligible brands page, the ESP and federal program pages, the rebates article, the French federal page, the home page and
  the US Bosch and Carrier guides (one h1, no sideways scroll, no script errors, one GA tag); `/ca/plan/` 301s. Before the push:
  build and gate clean, `test:calc` 18 of 18, US planner 27 of 27, `check_html_attrs` OK on the three sites, drift 0 on .ca and .com,
  78 local page checks passed. Committed as David Bussell (portfolio rule; this file names no author).
- **Follow-ups (same evening, `82ca432`):**
  - *Northern BC heat pump rebates* (north of 100 Mile House, leaving oil, propane or gas): Better Homes BC's rebate page names the
    Province as the funder; BC Hydro's heating page says that since December 1, 2026 the program isn't accepting applications for
    Province-funded rebates (BC Hydro- and FortisBC-funded rebates continue); BC Hydro's rebate table, updated November 2026, no longer
    lists the northern offers. Marked paused in programs.json (Home Energy Improvement Bonus notes and FAQ), provinces.json,
    articles.json, the northern BC article, heatpumps/rebates-ca.json and calc/rebates.json; feed item added.
  - *Ontario Home Renovation Savings, assessment path:* the Terms and Conditions and the Additional Program Eligibility Requirements
    (both "Version date Oct 2026"; downloaded with curl, they open from the cloud) say the follow-up is due within 180 days of the first
    assessment or by December 31, 2027, whichever comes first, and must be booked in the program's tracking system by November 30, 2027.
    Replaced March 31, 2027 wherever it meant this program (the Rénoclimat old-rules, NB advance, NWT program year, federal OHPA and NB
    in-store dates of March 31, 2027 are other programs and stay); place pages regenerated; feed item added, the October 27 item kept as
    history. No official date was found for the standalone attic rebate.
  - *FurnacePrices.ca heat pump prices:* the live page reads "Updated October 9, 2026" and still gives the ranges the site cites
    ($12,000 to $18,000+ cold-climate ducted, $5,000 to $8,000 single zone, $8,000 to $16,000+ multi-zone, $25,000 to $40,000+
    ground-source); the "$12,000 to $20,000+" a review reported came from a stale copy. Only the source date changed (picks data,
    overrides, model.json notes, sources.json).
  - Live: audityourhome.ca `6b19c1faefa77275772e28a3`, audityourhome.com `6b19c1faefa77275772e28a8`, audityourbuilding.com
    `6b19c1fa0ed75d67f6c92d8b`. Checked locally and live at 375 and 1280 on 16 pages (one h1, no sideways scroll, no script errors,
    the new wording); build and gate clean, `test:calc` 18 of 18, US planner 27 of 27, `check_html_attrs` OK on the three sites.

## State (2026-12-04)
- **LogisVert wording live (evening of 2026-12-04, `33ec2d5`, pull request #3):** audityourhome.ca `6b1381bc9e7f8935c846b098`,
  audityourhome.com `6b1381bcbd2260da256c3f09`, audityourbuilding.com `6b1381bc67841fa16b7b3f49`. Checked live: the heat pump buying
  guide and `/heat-pumps/quebec/` carry the new lines and `/fr/thermopompes/` the French one; `/ca/plan/` still redirects; one GA
  tag on each home page. The first preview builds failed with "git ref pull/3/head does not exist" (Netlify fetched the pull
  request before GitHub had the ref). Closing and reopening the pull request does not retry them; a new commit on the branch does.
- **Search (read in Search Console on 2026-12-04): both home sites lost their Google visibility in mid-November.** audityourhome.ca
  went from 505 to 729 impressions a day (November 6 to 14) to 42 on November 15, and audityourhome.com from about 1,400 to 2,450 a
  day to 42 on November 22; each has had about 50 a day and no clicks since. No manual action, pages still indexed, no deploy on
  either drop day, and the old addresses redirect cleanly. It falls inside Google's November core update (November 10 to 24) and
  on top of the address moves of October 12 and November 2. The full reading is in the Claude Doc "Site Portfolio Reset Plan",
  section "December 4, evening". **The title test in "State (2026-11-28)" can no longer be read**, the well water baseline no
  longer holds, and the weekly Search Console trip wires need new baselines. Count search-driven income from these sites at zero
  until the daily numbers recover, and add no new page sets meanwhile.
- **Fonts served from the site (merged to `main` on 2026-12-04 from branch `perf/self-host-fonts`, by pull request, on top of
  the December 3 accessibility and security-header commit `5ef1d59`).** The Google Fonts
  stylesheet is gone from `Base.astro` and `BuildingBase.astro`. The same 21 woff2 files Google served (Archivo 600–900, Public Sans
  400–700 and italic 400, IBM Plex Mono 500 and 600, with Google's subsets and unicode ranges) are in `src/assets/fonts/`, with
  their `@font-face` rules in `src/styles/fonts.css`. Vite fingerprints them into `/_astro/`, which is how `postbuild.mjs` carries
  them to the building site too (files in `public/` other than its own root files do not reach `dist-bu/`). The body and display
  latin files are preloaded. Why: the stylesheet held up first paint on all three sites (about 0.8 s in the December 3 lab tests)
  and was a third-party request on every page.
- **`/_astro/*` is cached for a year (`immutable`)** by a `[[headers]]` rule in `netlify.toml`, the file all three linked
  projects build with, after the security headers rule (the two fallback tomls carry it too). Every file there has a content
  hash in its name. Before this the live sites answered `max-age=0, must-revalidate` for them.
- **Checked:** `FORMS=netlify npm run build` clean (publishing gate clean; 1,966 / 393 / 88 pages), `test:calc` 18 of 18,
  `tools/us/test-plan.mjs` 27 of 27. Full-page screenshots of 15 pages across the three sites at 375 and 1280 px, before and
  after: 29 of 30 pairs are pixel-identical and the building home at 1280 px differs by 20 pixels of 8.1 million, on a photo's
  edge. No page requests `fonts.googleapis.com` or `fonts.gstatic.com`. When comparing full-page screenshots, scroll the page
  first: a lazy-loaded photo that has not loaded yet shows up as a false difference.
- **To add a weight or family later:** fetch Google's css2 URL with a browser user agent, download the woff2 files it names,
  and add the `@font-face` blocks to `fonts.css`. Keep the relative `url('../assets/fonts/…')` form.

## State (2026-11-28)
- Ontario Home Renovation Savings: Enbridge Gas extended the program from November 30, 2026 to **March 31, 2027** (contractor notice
  October 27, 2026; reported by GNI and Renovation Advisor; the official with-assessment page shows no dates). Every "booked by
  Nov 30 / done by Dec 31, 2026" line now says done within 180 days and by March 31, 2027 (the first pass, `1f4946b`, covered the
  program data; the second, below, the generated place pages and the hand-written ones); a feed item was added to
  `program-updates.json`. Re-read the official terms PDF when it's updated and adjust.
- Netlify projects linked to GitHub (see Netlify below); the first linked deploys publish `a733a23` (Nadeau) and the US sharing change.
- **Publishing gate: clean** since the computed local sections (see "Thin content" above); no `THIN_GATE=warn` is needed after Nov 30.
- **The place pages were regenerated (2026-11-28), and they had been stale.** `src/data/local/cities/*.json` and `src/data/areas/*.json`
  copy each program's summary out of `programs.json` when the generators run, and nobody had run them since before November 7. So
  every Ontario city and area page still told readers the Home Renovation Savings follow-up was due December 31, 2026, and every
  place page still described the federal heat pump rebate as "announced October 8". Both are right now. **After any change to
  `programs.json`, run `python3 tools/local-pages/gen_pages.py`, `python3 tools/areas/gen_areas.py` and
  `node tools/fr/build-villes.mjs`, and read the diff** (a field-by-field comparison with `git show HEAD:<file>` is quicker than a
  text diff: each city file is one long line).
- **The same search found the old deadline in hand-written pages too**, missed by the first pass that day: `LocalSwitcher.astro`,
  `src/lib/find.ts`, how-it-works, the Ontario requirements and Toronto loans articles, the "what is an audit" article,
  `find/[city].astro`, and `guides.json`, `provinces.json`, `learn.json`. All now say within 180 days and by March 31, 2027.
  `LocalSwitcher.astro` and the "what is an audit" FAQ also still had Rénoclimat's old $150 assigned evaluation; they now give the
  October 1, 2026 rules from `programs.json`. When a date or rule changes, grep the whole of `src` for the old wording, not only the data.
- **Nadeau in the generator:** commit `a733a23` had patched the generated city files by hand, so a regeneration would have dropped
  the fix. `tools/local-pages/out/cities.json` now carries `hrs: true` and `hrsVia` for Nadeau (what `build_data.py`'s `HRS_VIA`
  rule produces), `providers_block()` passes `hrsVia` through, and the count of "the seven approved organizations" leaves out an
  organization that works through one of them.
- **Ontario well water (the ranking plan's first item, done 2026-11-28):** every Ontario city and area page says the form can be
  filled in on Public Health Ontario's Water Testing Portal and that the report is posted there within 2 to 4 business days (the
  paper form still works). Each of the 30 Ontario city pages now has **"Where to get a bottle and drop off a sample in <city>"**:
  the health unit's own sites, addresses, days and cut-offs, its testing frequency, a first FAQ ("Where do I get a well water
  test bottle in <city>?") and the date the details were read. Records live in `tools/areas/research/health_units.json`, one per
  health unit, shared with the area pages: `cityUnits` maps a city to its unit and `wells.whereByCity` holds the city's own
  wording. Ten units were read on their own pages that day (Toronto through Public Health Ontario's lab, Ottawa, Hamilton,
  Middlesex-London, Windsor-Essex, Southeast for Kingston, Sudbury, Thunder Bay, Chatham-Kent, Lakelands for Peterborough), and
  Halton's depots, Brantford's office and Peel's sites were re-read (Peel listed no sites on October 8 and does now, so the
  Caledon area page gained its pick-up and drop-off places). Public bodies only, as Dave decided: no private lab is named.
  **Well water titles and descriptions** on all 70 city pages were shortened to what a results page shows (the old title ran to
  110 characters): Ontario cities lead with "free bottles and drop-off sites" or "where to get a free test", the others with
  "where to test and what it costs". Alberta's titles do not say "free": the plan could not confirm that from a current page.
  Baseline for the four-week comparison: about 5,670 impressions and 6 clicks in the 12 weeks to November 13, positions 9 to 18.
  Still open: London's health unit office (its page is unclear on whether the office takes samples, so the text sends samples
  to the laboratory), and hours everywhere, which change; re-read the records each quarter.
- **Title test, live with this push:** the Toronto, Montréal and Winnipeg energy cost calculators lead their title and description
  with the dollar figures (`TITLE_TEST` in `src/lib/calc/pages/energy.ts`, which has the baseline). Read Search Console for those
  three pages four weeks after the deploy; revert a city that loses position.
- **Live from GitHub (2026-11-28), `1875ea5`** (direct feed switched on in code for Energy Werx and Energie3R; US sends through
  the .ca domain): audityourhome.ca deploy `6b0b39a601387d5d7e2bf3bf`, audityourhome.com `6b0b39a665298161d4608467`,
  audityourbuilding.com `6b0b39a64448522ad229982f`. No page changed; one function on each residential project. **No email is
  sent until `RESEND_API_KEY` is in the Netlify projects** (see "Auto-replies and partner routing").
- **Before that, `d2743b5`** (the Ontario well water sections and the shorter well water titles): audityourhome.ca
  deploy `6b0b30bf8040e1789c8cf884`, audityourhome.com `6b0b30bf24a3f03de6d29c14`, audityourbuilding.com
  `6b0b30bf3f59731f102951af`. Checked in Dave's Chrome: the Brampton, Ottawa and London well water pages (new section, first
  FAQ, short titles), Calgary's title without "free", the Caledon area page's Peel sites, `/plan/`, `/geo.json`, the sitemap, one
  GA tag on each site, the .com Phoenix page, the building site's Toronto page and request form.
- **A commit that changes only notes** (this file, a README) can be pushed with `[skip netlify]` in its message: Netlify then
  builds nothing, so the push costs no credits and the live sites stay on the last built commit.
- **Before that, `6a84981`** (the gate fix, the regenerated place pages and the title test): audityourhome.ca
  deploy `6b0b2d4dc5c5c7b283bd526a`, audityourhome.com `6b0b2d4de05d28b004e72063`, audityourbuilding.com
  `6b0b2d4dd645c8532cc1ec40`. Checked in Dave's Chrome: the Saint John heat loss page's scale check (11 kW), no old deadline on
  the Toronto pages, the Toronto calculator's test title, the Okanagan humidity section, `/geo.json`, one GA tag on each site,
  the .com Phoenix page and sitemap (389 addresses), the building site's Toronto page.
- **Before that, `1f4946b`:** audityourhome.ca deploy `6b0b1f5b5494374fa6509d22`, audityourhome.com deploy
  `6b0b2079b08a701d135c2cc9`, audityourbuilding.com `6b0b152c1642eb16e4b0b655` (first linked builds). Checked in Dave's Chrome: the .ca
  Home Renovation Savings page says March 31, 2027, `/ca/plan/` → `/plan/`, `/geo.json`, forms still listed on .ca and .com,
  .com Phoenix page, `/provinces/ontario/` → .ca, the commercial address → audityourbuilding.com, Nadeau's listing (HRSP-approved,
  for-profit). Gabriel Nadeau and Mauralea Austin (Nova Scotia, sent to Efficiency Nova Scotia's assessment line) were answered
  from contact@audityourhome.ca the same day.

## State (2026-11-22)
- **Live: everything through `704150c`** on the two residential sites: advisors told introductions are free (`cecf9ef`; the .ca
  forms, privacy, about and for-professionals pages no longer mention a $40 referral fee), partner routing (`ccf16ce`), the
  November 16 price updates and gate exception, and per-site contact@ addresses (`704150c`, auto-replies from contact@ on .ca).
  Deploys (Netlify build of `git archive 704150c`): **audityourhome.ca** `6b02edb0d8980ceb200cc536` (21 redirect rules, 1 function),
  **audityourhome.com** `6b02ee6a7e0bfabe963541bc` (676 redirect rules, 1 function). The building site was not redeployed.
  Before that, both sites were on the 2026-11-16 deploys (.ca `6afb1572507f72a9aca7866c`, .com `6afb162667dca5db762bd7b7`).
- The cloud sandbox can't load the live domains (proxy 403), so the check was the build output and Netlify's deploy summaries;
  forms still listed on .ca. Upload needs `NODE_USE_ENV_PROXY=1` on the `npx @netlify/mcp` command and `netlify-mcp.netlify.app`
  allowed in the environment (added 2026-11-22).
- **US sharing model changed (Dave, 2026-11-22: "isn't that the point of them reaching out"):** the .com forms used to promise
  that details aren't shared with contractors. Now, like Canada, both US forms (`LeadFormUS` us-question, `QuoteForm` US) carry a
  required consent box to share the request with ONE certified auditor or contractor (one installer on the heat pump form), free,
  never more than one company; privacy `#requests`, about, thanks, the guide footer and the us-question auto-reply say the same.
  Gwen Johnson (Los Angeles, Nov 19) was forwarded to Building Doctors on Nov 20 under the old wording and told so on Nov 22.
- **Nadeau Energy Solutions (`a733a23`):** HRS-eligible through The Home Inspectors Group (`hrsVia`), for-profit; Gabriel Nadeau
  asked on 2026-11-19 and was told on 2026-11-22 it would be fixed. Confirm to him from contact@audityourhome.ca once it's live.
- **Not deployed yet (2026-11-22):** `a733a23` and the US sharing change. This session's proxy refused `api.netlify.com` and
  `netlify-mcp.netlify.app` (403), so the upload failed; deploy .ca and .com once those hosts are allowed.

## State (2026-11-12)
- **Live: everything through `82ade9f`**: the heat pump picks (Phase 0 and 1), the first two gear categories (radon monitors, air quality
  monitors), and the other session's auto-reply function (`submission-created`, live on .ca; switched off in code on .com and the building
  site). Deploys from `git archive 82ade9f`: **audityourhome.ca** `6af6338efdc2d32c7b5c4127` (21 redirect rules, 1 function),
  **audityourhome.com** `6af6342f05727cb2b188c221` (654 redirect rules, 1 function). audityourbuilding.com was not redeployed (its pages
  are unchanged); it is still `6af4ce7ed8661217efec6e73`. Dave chose "Deploy all" knowing the auto-reply would go live on .ca with it.
- The first push of the day was refused: another session had pushed `0c2a283` and `14a75e7` (auto-reply, Resend notes) to `main`. Our four
  commits were rebased on top (new hashes `9e106b2`, `ef04ff1`, `c02590d`, `82ade9f`) and pushed with `push-nov10.bat`. **Before bundling,
  check GitHub first**: the laptop's Linux shell can read the public repo (`git ls-remote origin refs/heads/main`, or a fetch into
  `refs/remotes/origin/main`), so a moved `main` shows up before Dave runs the push file.
- Checked live from the laptop's browser pane: .ca zone page (h1 and title "Best heat pumps for Southern Ontario and southern Quebec", one
  situation panel shown, 9 cards) at 375px and 1280px, the radon gear page at 1280px (seven seller links), every new and changed page
  answering 200 (picks index and zones, how we pick, BC and Ontario with two zone blocks, `/fr/thermopompes/` with two), `/ca/plan/` →
  `/plan/`, `/geo.json` → `ca`; .com hot-humid, very-cold and marine zone pages and the Miami and Phoenix pages direct; with the
  `ayh_site=us` cookie set through `/switch/` the picks index, how we pick, the hub and both gear pages (AQ page at 375px), and the privacy
  page's new `#requests` anchor; without it, shared pages redirect a Canadian visitor to .ca again (cookie cleared afterwards). Forms still
  listed on both projects. The auto-reply has had no submission yet, so its first log entry is still to read (Netlify → audityourhome-ca →
  Logs → Functions).

## State (2026-11-11)
- **Live: everything through `fa368d6`**, the quiet sky (see above). Same route as below: `_to_delete\ayh-nov11-quiet.bundle` fetched
  into the laptop's `two-sites` branch, Dave ran `push-nov10.bat` (pushed `d57bc3a` and `fa368d6`), then deployed in ship order from
  `git archive`: **audityourbuilding.com** `6af4ce7ed8661217efec6e73`, **audityourhome.ca** `6af4cedaa6c736a91a850d05`, **audityourhome.com**
  `6af4cf75f844a78e68e41f69` (redirect rules unchanged: 2, 21 and 643). Checked live from the laptop's browser pane at 375px and 1280px: the
  new wash with no animations and no old sky CSS on the three home pages, the building Toronto page, the .ca thanks page and .com Phoenix;
  .ca `/ca/plan/` → `/plan/`, `/geo.json` → `ca`, `/fr/` in `fr-CA`; the commercial address on both home sites and .com `/` and
  `/provinces/ontario/` still redirecting a Canadian visitor; every form still listed. The `ayh_site=us` cookie set to view the .com home
  from Canada was cleared afterwards.
- **Before that, from the morning deploys: everything through `4fead21`** (the US pictures, the planner and switch fixes, the
  three-site build and audityourbuilding.com, the sky look, and buckets A–D of the November 6 review including the French site). Pushed from Dave's laptop on 2026-11-11 (the cloud
  task can't push: the repo isn't in its sources; the commits came over as `_to_delete\ayh-nov10.bundle`, were fetched into the
  laptop's `two-sites` branch from the device shell, and Dave ran `_to_delete\push-nov10.bat` = `git push origin two-sites:main`;
  Computer use never reached the session, so it couldn't drive Git GUI). Then deployed in ship order, from `git archive`:
  **audityourbuilding.com** `6af4bbb129c81bd78b208fe0` (replaced the "Launching soon" deploy `6aeb3cb6f3fadba36951c0d6`; the old `notify`
  form and its one signup, from 2026-11-08, are still in Netlify Forms), **audityourhome.ca** `6af4bc6a7df88c1242ef9672` (1,946 pages, 21
  redirect rules), **audityourhome.com** `6af4bd55eaccbc9e59813cdf` (643 redirect rules).
- Checked live from the desktop app's browser pane on Dave's laptop (in Canada): the building site's home, Toronto page and request form at
  375px and 1280px, one GA include per page (so no Netlify snippet double-count); on .ca `/ca/plan/` → `/plan/`, `/geo.json` → `ca`,
  `/switch/?to=%2Fplan%2F` → the planner, `/services/commercial-energy-audit/toronto/` → the building site, the French pages (`lang="fr-CA"`,
  fr-CA/en-CA hreflang, 375px and 1280px) and the federal rebate page's November 1 rule; on .com `/provinces/ontario/`, `/fr/` and `/plan/` →
  .ca for a Canadian visitor, `/cities/phoenix/` stays, the commercial address → the building site, the US planner's two paths, Boston's
  sponsor note at 375px. The `ayh_site` cookie the check set in the pane was cleared afterwards.
- Forms: `building-audit-request` detected on the building site (0 submissions; the project's "any form" email notification covers it); .ca `audit-request` and `heat-pump-quote`; .com `us-question`, `heat-pump-quote` and the legacy `audit-request`. Netlify's field list for
  `audit-request` doesn't include the French form's `langue`, so don't count on it: French requests show as such in `subject`
  ("Demande d'évaluation en français (…)") and `context` (`fr-…`), which are registered.
- Still Dave's: Search Console for audityourhome.ca and audityourbuilding.com, the audityourhouse.com
  alias and DNS (see 2026-11-02), and bucket E of the November 6 review (parked).

## State (2026-11-02)
- `main` = the two-site split (this section) + the footer features from clickshift.ca/proudtowork.ca (where we work, connect with
  LinkedIn and Instagram, photo & data credits at `/credits/`, live year, tagline).
- Live (2026-11-02, both from `c5196cb`, the flag country picker): **audityourhome.ca** deploy `6ae8b7c977ecd4eba7a2689f`,
  **audityourhome.com** deploy `6ae8b8dae2c9c07a05aac009` (631 redirect rules). Before that the same day, from `f9798f6`: .ca
  `6ae80d6a9f265c6f51f5b979` (Dave added the domain in Netlify and pointed GoDaddy DNS, Let's Encrypt cert issued), .com
  `6ae8a04e6b391c0b0d1a766b`. Checked live from Dave's browser in Canada: CA on .com lands on the same page on .ca and US on .ca on the same page on .com
  (via `/switch/`); without the choice cookie, `/` and `/tests/radon/` on .com redirect to .ca, `/cities/phoenix/` (US-only) doesn't,
  `/provinces/ontario/` and `/ca/plan/` 301 to .ca. Both projects email dave@clickshift.ca on any form submission.
- Not done yet: `audityourhouse.com` (+ `www`) still points at GoDaddy parking; add it as a domain alias of the audityourhome project and
  point its DNS at Netlify (A `@` 75.2.60.5, CNAME `www` audityourhome.netlify.app) for the redirect rules to apply. Search Console
  property for audityourhome.ca (submit `/sitemap.xml`) is Dave's to add.
- Pushing: this cloud task can't push (proxy 403) and the laptop's Linux VM has no GitHub login; on 2026-11-01 the push went from Dave's
  laptop through Git GUI (Tools → a one-off command `git push origin two-sites:main` with his Windows GitHub login, removed afterwards).
- Earlier: live deploy `6ae0a1236ceaccd2859a083d` (2026-10-27) = `main` at `045017b` (regional rewrite, both countries under `/ca/` and
  `/us/` on audityourhome.com); before that `6ad7e24cad90198c04485fa1` (2026-10-20), whose source was recovered from Netlify's
  "Download source code" on 2026-10-26.
- Stack: Astro 5, data in `src/data/*.json`, generators in `tools/`, Supabase (accounts and alerts, Canada only, not enabled) in `supabase/`.

## Netlify
- Project `audityourhome` (`ac0a6bef-3d1a-4b0c-9234-5da336851fcd`) serves **audityourhome.com (US)** from `dist-us/` (`netlify.toml`),
  with `audityourhouse.com` + `www` as domain aliases (redirected by `_redirects`).
- Project `audityourhome-ca` (`dc8d8fbd-a528-48ac-b03a-584577f7c33b`, created 2026-10-29 as "audityourhouse", renamed 2026-10-30, forms
  enabled) serves **audityourhome.ca (Canada)** from `dist-ca/` (`netlify.ca.toml`).
- Project `audityourbuilding` (`a8074ca1-136b-45bc-934c-b3e2c9470c68`, created 2026-10-29) serves **audityourbuilding.com** from `dist-bu/`
  (`netlify.bu.toml`); see "Third site" above. It was already live with a "Launching soon" page before our site existed.
- **Linked to this repo since 2026-11-28** (all three projects, branch `main`): a push to `main` builds and publishes all three sites.
  `netlify.toml` runs `tools/deploy/netlify-build.sh`, which maps Netlify's `SITE_NAME` to `AYH_SITE` and publishes `dist-site/`
  (a copy of that site's `dist-<site>/`). So: build locally first, push only what should go live, and batch commits (each push is
  three production deploys, 15 Netlify credits each). The upload route in "How to deploy" still works as a fallback. Never create
  another Netlify site for the two residential domains; the building site's project is the only other one.
- All three tomls: `npm run build`, Node 22, `FORMS=netlify` (renders the forms as Netlify Forms) and `AYH_SITE=ca|us|bu`, which postbuild
  checks against Netlify's `SITE_NAME` so the wrong toml can't publish one site's pages to another.
- Netlify Forms: Canada `audit-request`, `heat-pump-quote`; US `us-question`, `heat-pump-quote`; buildings `building-audit-request`.
  Notifications are set per site in the Netlify UI (Forms → notifications).
- **Email addresses (Dave, 2026-11-21):** each residential site shows and replies from its own **contact@** address,
  contact@audityourhome.ca and contact@audityourhome.com (`contactEmail` in `SITES`, `src/config/site.ts`; the footer, forms'
  email fallbacks, privacy, about and thanks pages and the Organization JSON-LD read it per site). Both are Google Groups in the
  Click Shift Workspace (Dave owner, team@clickshift.ca member); both domains have Google MX and SPF in GoDaddy since 2026-11-21.
  audityourbuilding.com has no inquiry yet, so it keeps Dave's address (`BUILDING.contactEmail`) until its first real request.
  The hello@ addresses are gone; don't bring them back.
- GitHub Pages is no longer the host (`.github/workflows/deploy.yml` removed 2026-10-29). `.github/workflows/alerts.yml` still runs hourly
  and does nothing until its Supabase and Resend secrets are set. `PUSH-TO-GITHUB.bat` was the old laptop publishing loop (Pages era).

## Page not found fixes (2026-12-25)
- Page not found fixes, Dave by voice 2026-12-25, separate checker. The three 404 pages run a small script that drops what a mail app glued onto a link (`/x/&source=gmail...`) and tries the
  real page once; `/contact` goes to `/about/` on all three sites (postbuild.mjs).
- Deploys (Git-linked build of `fb473b7`): .ca `6b2eb6caf9eaff3f5a716c51`, .com `6b2eb6ca72f341212b6fb5a4`, building
  `6b2eb6cace1f638d45ff56ff`. Checked live on .ca and the building site.

## How to deploy (needs Dave's OK in the chat)
Build locally first (`npm ci && FORMS=netlify npm run build`, then `npm run -s test:calc`, `node tools/us/test-plan.mjs`) so a broken
build never reaches Netlify. Then, for each site, from source only:
```
rm -rf /tmp/ayh-deploy && mkdir /tmp/ayh-deploy && git archive HEAD | tar -x -C /tmp/ayh-deploy          # US: netlify.toml as is
rm -rf /tmp/ayh-deploy-ca && mkdir /tmp/ayh-deploy-ca && git archive HEAD | tar -x -C /tmp/ayh-deploy-ca \
  && cp /tmp/ayh-deploy-ca/netlify.ca.toml /tmp/ayh-deploy-ca/netlify.toml                                  # Canada: swap in the CA toml
rm -rf /tmp/ayh-deploy-bu && mkdir /tmp/ayh-deploy-bu && git archive HEAD | tar -x -C /tmp/ayh-deploy-bu \
  && cp /tmp/ayh-deploy-bu/netlify.bu.toml /tmp/ayh-deploy-bu/netlify.toml                                  # Buildings: swap in the BU toml
```
Call the Netlify MCP `netlify-deploy-services-updater` (`deploy-site`, the site id) and run the command it returns from inside that
directory. Netlify builds it with its `netlify.toml`. Never paste its proxy token anywhere. **Order: the building site first** (the
residential redirects send visitors there), then the Canadian site (its domain must answer before the US site starts redirecting
Canadians there), then the US site. Afterwards, on each site: the pages you changed at 375px and 1280px, the home page, an old address
redirecting (`/ca/plan/` → `/plan/` on audityourhome.ca; `/ca/plan/` and `/provinces/ontario/` on audityourhome.com → audityourhome.ca;
`/services/commercial-energy-audit/toronto/` on either → audityourbuilding.com/commercial-energy-audit/toronto/), `/geo.json` answering
(residential sites), `/switch/?to=%2Fplan%2F` landing on the planner, `get-forms-for-project` still listing the forms (on the building
site: `building-audit-request`), then record every deploy ID here.

## Systems added 2026-10-26 (regional rewrite)
- **Glossary:** `src/data/glossary.json` (199 sourced terms, ca 169 / us 168) is the source of truth; `tools/glossary/import.mjs --check`
  validates it. `tools/glossary/link.mjs` (run by `npm run build`) links the first visible use of each term on every /ca/ and /us/ (build-path)
  page; `public/gl.js` shows the tooltip/tap popover and links browser-rendered results (`GlossaryRuntime.astro`). Province-only
  terms (HRSP) link only on that province's pages. Patterns are shared with gl.js via `src/lib/glossary-patterns.mjs`.
  An entry may carry `answer` (opt-in, since 2026-12-29): a dated status answer, "As of <Month D, YYYY>, ...", that opens its page
  right under the h1 in place of the short lede (`GlossaryTerm.astro`; the import check refuses one without the date). `short` still
  feeds the tooltips, the meta description and the related lists. Only `canada-greener-homes-loan` has one (CMHC's page read
  2026-12-29; NRCan's pages answered with an AWS WAF challenge that day, so its body's NRCan sentence rests on the 2026-10-26 reading).
- **Climate profiles:** `src/data/climate/{us,ca}.json` (9 US / 7 CA profiles + every metro, city and province) via
  `src/lib/climate.ts`; `RegionalNeeds.astro` renders them (full on city/metro guides, service/compact/heatpump variants elsewhere).
  `tools/local-pages/gen_pages.py` reads the CA file for climate-aware service text.
- **Reading guides:** `src/data/reading-guides.json` + `ReadingGuide.astro` (`#reading` on every test page and in both planners).
- **Journey:** `JourneyBar.astro` + `src/lib/journey.ts` (Your free plan → Book the audit → The audit visit and report → Upgrades and rebates).
- **Planners:** CA logic in `src/pages/ca/plan/index.astro` + `src/lib/ca/plan-helpers.ts` (answers in the # hash, no analytics);
  US cooling model in `src/lib/us/plan-cooling.ts` from `src/data/us/cooling-model.json` (`node tools/us/test-plan.mjs`).
- US common problems: `src/data/us/issues.json` → `/issues/<slug>/` on the US site. US text cleanup of research-note wording: `src/lib/us/clean.ts`.

## US visuals (2026-11-04, Dave: "make the American side as visual as the Canadian one", then "Use Canva")
- **Regional house pictures:** nine AI-generated images, one per US climate profile (the keys are the profile keys in
  `src/data/climate/us.json`), made with Canva's image generator on 2026-11-04. Files `src/assets/photos/us-<profile>.jpg` (1200×800),
  registry `src/lib/us/photos.ts` (`REGION_KEYS`, `REGION_PHOTOS` with alt text and the Canva media id of the 1536×1024 original),
  component `src/components/us/RegionPhoto.astro` (same viewfinder frame as `Photo.astro`; one `region`, or a `regions` mosaic).
  They are deliberately **not** in `PHOTOS` (`src/lib/photos.ts`): that registry is credited on both sites, so keeping them apart leaves the
  Canadian pages and credits byte-identical. They are credited on the US `/credits/` page only (`CreditsPage.astro`). Every place that
  shows one labels it an illustration; never describe one as a real home.
- **Where they appear:** the home page's "Nine climates" grid, the metro page and city-index heroes, the `MetroCard` thumbnails (four
  hand-picked crops per picture, `CROPS` in `src/lib/us/visual.ts`; a metro takes the crop at its position in its profile so neighbours
  differ) and each metro page's social card (`getImage`, 1200×630).
- **Other US-only components:** `DegreeBars` (NOAA heating and cooling degree days, one shared scale), `MetroSignature` + `HomeGlyph` ("How
  <metro> is built": Census median year built in era colours, same palette as the Canadian era bars), `StateTileMap` (50 states + DC tile grid
  on the programs, states and home pages, status colours from `lib/us/programs.ts`). Data for all of them: `src/lib/us/visual.ts`.
- **The originals:** the cloud sandbox cannot download from `export-download.canva.com` (proxy policy denial, do not route around it), so the
  1200×800 files were stitched from 2×2 tile read-backs of the Canva design `DAHZ-VRJf4E` ("AuditYourHome US photos (export staging)" in
  Dave's Canva; pages 2–10 are the nine full 1536×1024 originals). For full size, export that design as JPG from Canva. The drawn-SVG
  scene engine that came first was removed once the Canva pictures replaced it.

## Standards
- Check every change at 375px and at 1280px+ before saying done.
- Keep the SEO basics (title, description, canonical, Open Graph, sitemap, `robots.txt`) intact.

## Program review dates and the older-refrigerant COP (2026-12-15, `6a5a289`; core sites review, Dave: "Yes, put it live")

- The footer (EN and FR), the programs tracker intro and the local switcher said program facts were reviewed on one date (Oct 2),
  while each program in `programs.json` carries its own later `lastVerified`. They now give the range, built by
  `src/lib/program-dates.ts` from that file, so it moves when programs are re-checked. `SITE.dataReviewDate` still dates the
  test guides, which were verified then.
- Brand pages and the hub's brands table quoted a best COP at 5°F from an R-410A model (Mitsubishi Electric 3.28) while the model
  tables show only R-454B and R-32 (best 2.70 in Canada). `BrandPage.astro` now says when the headline is an R-410A model and gives
  the newer-refrigerant best (from `st.top` where `st.topA2L`); the hub's brands-table intro says the figures include R-410A.
  A cleaner fix is a `bestCop5A2L` field in `tools/heatpumps/build_estar.py` at the next ENERGY STAR refresh.
- The Ontario heat pump figures in the review ($1,250 a ton up to $7,500, and a $5,000 cap) were both right: the cap is HRSP's
  per-home maximum for Enbridge gas-heated homes. No change.
- Deploys (Git-linked build of `6a5a289`): .ca `6b20967086f6f98ab42ce5a3`, .com `6b2096705d3c553d69880669`. Checked on the .ca
  permalink at 1280 and 500 px: Mitsubishi Electric brand page, /programs/ intro and footer.

## Program meta descriptions take their check date from the record (2026-12-22, growth run; not deployed when written)

- A hand-written `seoDescription` in `programs.json` names its check date only as `{checked}` (filled with lastVerified, as the
  "Checked by" line is), and a French `description` in `fr/programmes.json` only as `{verifie}`. `withCheckDate()` in
  `src/lib/program-dates.ts` fills the token and fails the build on a check date typed by hand. Five descriptions had said
  "Verified October 8, 2026" on pages re-read December 15.
- /programs/federal-tax-credits/ (US) opens with "Filing a 2026 tax return" (#return-2026), checked against irs.gov on
  2026-12-22 (sources in portfolio-hq runs/growth/2026-12-22/audityourhome-build/sources.md). /instructions/i5695 now serves the
  2026 instructions (carryforward only); the 2025 instructions are the prior-year PDF.

## US open-state count, metro cards and income-qualified audits (2026-12-15, `cad6b93`; core sites review, Dave: "Yes, put it live")

- The US home page said more states were "taking applications" than the map showed green. The sentence now counts from the same
  data as the map: green is fully open, amber is open with limits (paused or waitlisted states are counted apart), and the map key
  says the same.
- Metro cards counted free in-person visits that only income-qualified households can get. `MetroCard.astro` now marks those
  "Income-qualified" and adds an "Also here: a free in-person assessment open to all incomes" line where one exists.
- The planner's assessment list (`src/lib/us/plan-client.ts`) shows an "income-qualified" chip next to programs that need it.
- Deploy (Git-linked build of `cad6b93`): .com `6b2097f35646494d6cfe745b`. US-only, so .ca had nothing new. Checked on the .com
  permalink: home page sentence, map key and New York card at 1280 px; the Chicago 60614 plan at 500 px shows the
  "income-qualified" chip on the ComEd in-home assessment and on the Chicago Bungalow Association intake.

## US metro rebates re-checked against a ChatGPT audit (2026-12-15, `d9661b1`; ChatGPT cross-review, Dave: "continue all the ChatGPT work")

- Source: ChatGPT's `US_metro_rebate_audit_2026-12-14.md` (54 edits, 31 missing listings), saved as unverified claims in the
  task notes (`us-rebates-queue.md`). Only claims confirmed on the utility's or state program's own page were applied.
- Applied: Nicor insulation ended for new work Dec 12 (Chicago); BGE and Pepco Quick Home Energy Check-ups paused (Baltimore, DC);
  Ameren CommunitySavers closed for 2026 (St. Louis); Con Ed HPWH back to $1,300 (the $1,500 promo ended Nov 30); NYSERDA Weather
  Ready closed, with Comfort Ready Metro New York added; Dominion evaluation and HPWH ($250/$400) end Dec 31; BGE HPWH ends Dec 31;
  MEA geothermal grant ended (the BGE loan line is unverified); LADWP/IID GO ZERO Phase 2 amounts and open status (LA, Riverside);
  GA HEAR partly open; state status for WA (DOE approved Dec 2), OR (approved Nov 13), PA ("Coming Soon- Spring 2027"),
  WV (launched Oct 5) and NH (Energy Saver NH open); PGE winter heat pump offer added (Portland). Nothing was removed.
- Didn't hold up: Peoples Gas gas heat pumps were already listed. Not checked yet: Comfort Home closure, Colorado (state page
  stale), Mass Save HPWH amounts, NH amounts, and most other edits and missing listings in the queue file.
- Deploys (Git-linked build of `d9661b1`): .com `6b20b1e48212a5028c26bc81` (commit confirmed), .ca `6b20b1e47bb0738bd4e16aea`,
  building `6b20b1e4b734a05b182967d4`. Checked live on .com via /switch/: Chicago, New York, Baltimore, Washington DC, Portland,
  Atlanta show the new wording.

## Brand guide lineups and a building recommissioning article (2026-12-15, `d241e93`; advisor recommendations, Dave: "just do all the sites")

- audityourhome.ca: `lineup` tables for Fujitsu, Bosch, Daikin, Napoleon and Gree, with `decoder` sections for Fujitsu, Bosch and
  Daikin (see the brand guide section). Every row comes from the maker's Canadian page, catalogue or spec sheet in the guide's
  sources. No new pages; all 42 guides and the rebate-eligible brands page already existed.
- audityourbuilding.com: `/articles/building-recommissioning-canada/` (in `src/data/building/articles.json`, drawn tile in
  `ARTICLE_TILE`). Chosen on Semrush Canadian volume ("recommissioning" 110 a month, KD 14; "building recommissioning" 40), since
  Semrush has no organic data for the domain and its Search Console queries aren't recorded here. Facts from NRCan's EBCx page
  (5% to 20%, payback 3 years or less), Save on Energy EBCx, Énergir recommissioning, BC Hydro Continuous Optimization and
  Efficiency Nova Scotia Building Optimization, all read 2026-12-15. NRCan's newer EBCx page says 5% to 20%; `commercial-hvac.astro`
  still cites the older recommissioning page (5 to 15%), left as is.
- audityourhome.com: nothing changed. Git history from Nov 18 to Nov 24 touches forms, contact addresses and partners only; no robots,
  sitemap, canonical, noindex or postbuild change, so nothing in the repo explains the Nov 22 drop.
- Deploys (Git-linked build of `d241e93`, commit confirmed on all three): .ca `6b20caadd176dc448ff6c10c`, .com
  `6b20caad1e08b5ddc26d7a1d`, building `6b20caad7244ecaf0b3f832e`. Checked live: the article (one h1, no noindex, five sources)
  and the Fujitsu, Bosch, Daikin, Napoleon and Gree guide pages show the new range tables and model-number sections.

## Weekly growth run, 2026-12-15 (portfolio-hq `runs/growth/2026-12-15/`)
Six commits, each passed a separate checker, pushed together as `df1bb61`. Git-linked deploys, all ready 2026-12-15 about 20:07 UTC:
.ca `6b219d78d1f99f0b1dda96c4`, .com `6b219d78dc27bb3236f8b05e`, building `6b219d78f436bc570a1f1552` (21 redirect and 2 header rules on .ca).
- `336fc22` program records: 12 of the 16 open Canadian records re-read at their official pages and dated 2026-12-15 (BC, Alberta, both
  Home Renovation Savings records, Toronto HELP, CMHC, Manitoba, Rénoclimat, LogisVert, NB, NS, NL); National Heat Pump Rebate, CGHAP,
  PEI and the territories kept their old dates (canada.ca and the others would not load from the workspace). BC Home Energy Improvement
  Bonus kept open (the requirements for invoices from 2026-12-01 and BC Hydro still offer it, while Province-funded rebates are paused);
  Edmonton CEIP open (first come, first served, intake paused after 150 pre-qualifications); NL TakeCharge Greener Homes paused; LogisVert
  guide v1.11 allows other governments' grants. The .ca home (EN and FR) now says "Program facts checked against official pages between
  September 28 and December 15, 2026" from the records, not `SITE.dataReviewDate`. Sources in the run folder (`audityourhome-build-A/sources.md`).
- `72fbaeb` /favicon.ico and /apple-touch-icon.png on all three sites (per site, from postbuild), and a new /llms.txt on .ca written by postbuild
  from data. The .ico had answered the 404 page 1,986 times in the 7 days before (mostly Edge's new-tab page).
- `ce477f6` US: 11 year-end records carry `ends: 2026-12-31` (each confirmed on its own page; the card's 34 could not be reproduced, its own
  pattern finds 28) and US page stamps come from the records' own dates. **"Ended" appears only in a build on or after 2027-01-01: push or
  trigger a build in the first days of January.** Before that build, drop the BGE end date if Maryland's PSC extends it; Nicor applications
  run to 2027-01-31.
- `56c4933`, `df1bb61` /articles/heat-pump-rebates-canada/: one "as of December 15, 2026" answer first, province table "Status as of December 15,
  2026", "Edited by David Bussell · Updated ..." and a Person author in the schema (opt-in per article record).
- `0d43b97` /programs/national-heat-pump-rebate/ (and the French twin) opens with "Can I apply now? Not yet", then "Check that your heat pump is
  on the list"; every program page (22 EN, 3 FR) prints "Checked by David Bussell on <date>" with Article schema and dateModified =
  lastVerified. The federal record keeps 2026-11-07 because canada.ca did not load; the page says so.
- Left for follow-up orders (portfolio-hq queue): Nova Scotia oil-to-heat-pump record still says "closed July 2" while its page shows extra
  spots through partner contractors; LogisVert "$54,000" geothermal cap and "November 26, 2025" ENERGY STAR date still on several data files and
  three brand guides though not on today's LogisVert page; the Toronto/Ontario article's old income limits and Ottawa "waitlisted"; "eight-year"
  on the federal page; the four records not re-read; the Mass Save record URL 404s; SCE ESA takes no new projects; the DOEE record quotes Dominion.

## llms.txt on all three sites (2026-12-15, `d75c477` + `fd4cc99`; Dave: "Can we set up one of these for all my sites")
- 2026-12-15: added /llms.txt on audityourhome.com and audityourbuilding.com (deploys .com `6b21dce317d1432eb7919ab7`, building
  `6b21dce31c932618ccb6e7d7`; .ca rebuilt by the same push, `6b21dce39edec12d765c89b5`, its llms.txt byte-for-byte unchanged). Git-linked
  builds of `fd4cc99`, published 2026-12-16 00:36 to 00:38 UTC; each file passed a separate checker and is live as built (200, text/plain).
- `tools/country/postbuild.mjs` writes all three: .ca from the program data as before (`llmsTxtCa()`), .com and building from each built
  page's title and meta description (`llmsTxtUs()`, `llmsTxtBu()`; helpers `pageMeta`, `llmsLine`, `noEmDash`, `finishLlms`). Section names
  are the menus' labels; a page that isn't built or is noindex drops out; a description with a stock phrase is left off; a title's " — "
  becomes ": " or ", ".
- 2026-12-16 (branch `wo-2026-12-16-llms-ca`, portfolio-hq order `2026-12-15-audityourhome-ca-llms-txt-fixes`, not deployed when written):
  the .ca file follows the same house rules. `llmsTxtCa()` reads titles and descriptions with `pageMeta()`; a program title's status tail
  goes in brackets ("how to apply (active, limits apply)"), a French title takes " : " like the site's French titles, the rest goes through
  `noEmDash()`. Every link line has the page's meta description, or its lede paragraph when the description uses a stock phrase
  (`/how-it-works/` says "unlocks"); program lines keep their status and check date instead, because several program meta descriptions
  still name an older check date than `lastVerified`. The counts no page printed (programs and open programs, brand guides, province
  pages) are gone; the city counts stay. `STOCK_PHRASES` now catches word forms ("unlocks"); the .com and building files were
  byte-for-byte the same after it.
- Every build also makes new random ids for the other forms (`lfu-`, `rf-`, `hpq-`): mask all four prefixes when comparing two builds.
- Every build makes new random form field ids (`lf-xxxxxx`), so Netlify reports every page with a form as changed (1,717 on .ca this time)
  even when nothing else changed.
- 2026-12-16: the .ca file tidied (morning run work order, separate checker PASS): commit `cc23500`, Git-linked deploys; .ca
  `6b2289d72c99c127c551d24f` (21 redirect rules, `submission-created` deployed). Live .ca /llms.txt is byte-identical to the build;
  .com and building /llms.txt unchanged. Outside the order, found by the checker: five program meta descriptions (CMHC, Manitoba,
  Rénoclimat, LogisVert, Nova Scotia) still say "Verified October 8, 2026" while the pages say December 15, and the /fr/ meta
  description says "ce que votre maison a besoin" (should be "ce dont").

- 2026-12-21: Dave's personal Instagram link removed from all four footers ("pull my personal instagram off the site"), pushed as `0c009a6`; the Git-linked builds published .ca `6b29869517b4a789bb18a002`, .com `6b298695f0901dd68786667d`, building `6b29869598a34b13e8ebcf28`. Checked live: no instagram.com link on the .ca or .com home page. His LinkedIn stays.

## Weekly growth run, 2026-12-22 (portfolio-hq `runs/growth/2026-12-22/`)
Commits `0f793a7` and `daee9c7`, each order passed a separate checker (the tax credit page on round 2). Git-linked deploys, ready 2026-12-22 about 18:35 UTC:
.ca `6b2ac1f8645bfc236c0e3946`, .com `6b2ac1f7d4610185e36e0f9f`, building `6b2ac1f7c0848f8efe870d53` (no building page changed).
- .ca: program meta descriptions take the record's lastVerified through `{checked}` and `withCheckDate()` (src/lib/program-dates.ts), which stops the build on a typed check date; /fr/ reads "ce dont" (meta, intro, planner line). Live: /programs/logisvert/ says "Verified December 15, 2026".
- .com: /programs/federal-tax-credits/ opens with "Filing a 2026 tax return" (25C and 25D give nothing for 2026 work; only an unused 25D carryforward reaches a 2026 return; a missed 2025 claim is fixed with Form 1040-X), first FAQ for the 2026 return, Article schema (David Bussell, dateModified 2026-12-22), title "Energy tax credits in 2026: 25C and 25D ended | AuditYourHome". IRS pages read 2026-12-22 with curl (WebFetch timed out in the unattended run); sources in the run folder. Indexing requested.
- Search Console (first read in a run): .ca 1,352 impressions, 2 clicks (28 days to 2026-12-20); .com 1,214, 0 (cliff on 2026-11-22: 763 to 42 a day); building 3,321, 5 and growing (/reporting-rules/ 1,148 at position 6.6, 1 click).
- Left: the territories program FAQ says "Verified October 8, 2026" against a record dated October 19 (in the follow-ups queue item).


## Amazon.ca store ID (2026-12-23, `244bb14`; Dave: "Fix the links")
- `AFFILIATE.amazonTagCA` in `src/config/site.ts` is now the Amazon.ca Associates store ID (`clickshift05-20`). The .ca gear guides and gear picks had linked to Amazon.ca with no tag, so no sale counted. Both the US (`clickshift-20`) and Canada accounts were warned by Amazon on 2026-12-11 that they need three qualifying purchases by about 2027-03-10.
- Git-linked deploys: .ca `6b2bdce99abeab3c67c6c218` (ready). Live check: audityourhome.ca/products/radon-monitors/ Amazon.ca links carry the tag; audityourhome.com/products/radon-monitors/ still carries the US tag.

## Dec 26 2026 core-review fixes
- 2026-12-26 core-review fixes: `0452da5` live as Git deploys `6b3052616537289f1f5d4b22` (.ca) and `6b30526166a12f054b63eb79` (.com): US planner privacy lines, .ca rebate chip and payback say "about" when the rebate is not confirmed, Ottawa FAQ when no provider publishes a price.

## Weekly growth run, 2026-12-29 (portfolio-hq `runs/growth/2026-12-29/`)
Pushed a7d7d10 (four commits: f51d9f1, 8a40ede, 22bda9c, a7d7d10), each order passed a separate checker on round 2. Git deploys ready 2026-12-29 about 22:33 UTC: .ca `6b3434f4340604c1bbbf3600`, .com `6b3434f44d9fa91701f581e8`, building `6b3434f44aef4574527d4d06` (no building page changed).
- .ca: /glossary/canada-greener-homes-loan/ opens with a dated answer read on CMHC's own page (closed to new applications since October 2, 2025; share information only through the loan portal; CMHC never asks for a deposit). New opt-in glossary field `answer` (must start "As of <Month D, YYYY>, "; checked by tools/glossary/import.mjs). The entry's short (the tooltip on about 295 pages) gives October 1, 2025 as the last day to apply, the date every other page uses. NRCan's pages answered a bot challenge, so the body sentence on approved loans still rests on the 2026-10-26 reading.
- .com: 95 of 102 Home Energy Rebates rows re-read on each state's official page (checked 2026-12-29). Not read (bot checks or 403): Arizona HOMES, Massachusetts, Minnesota; South Dakota has no state page. Those keep 2026-10-12 and every hub page names them (`olderRows()`, `statesCheckedLine()`, new `rowsReadAgain()` in src/lib/us/programs.ts). /programs/states/ and /programs/home-energy-rebates/ open with a computed, dated answer (13 states plus DC taking applications for at least one program), "Checked by David Bussell", Article schema and a first FAQ. DOE's program page label is "updated December 1, 2026". Denver's metro line (`statusChecked: 2026-12-29`) opens "open with limits"; /cities/ says 10 of 26. Michigan paused (2026-12-22), Wisconsin HEAR fully reserved.
- Still to do: a build on or after 2027-01-01 for the year-end "Ended" records; the federal programs card on each state page still says "verified October 12, 2026".
