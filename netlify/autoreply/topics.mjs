// What a visitor asked for, read from the form they used. One place, used twice: the forms put the key in their
// thank-you address (/thanks/?sent=1&for=<key>) and core.mjs words the automatic reply with it.
// Wording only. Who receives a request is decided by serviceOf() and matchPartner() in core.mjs, which don't use this file.

const text = (v) => (typeof v === 'string' ? v.trim().toLowerCase() : '');

/** The Canadian test guides (/tests/<guide>/). Their forms promise a registered advisor with that test on the list. */
const CA_GUIDES = {
  'guide-radon': 'visit-radon', 'guide-well': 'visit-well', 'guide-lead': 'visit-lead', 'guide-asbestos': 'visit-asbestos',
  'guide-mold': 'visit-mould', 'guide-co': 'visit-co', 'article-vermiculite': 'visit-asbestos', 'guide-wood-burning': 'wood',
};
/** The Canadian local test pages (svc-<service>-<city>, area-<service>-<area>). They promise the right professional or lab. */
const CA_LOCAL = [
  ['radon-testing', 'radon'], ['well-water-testing', 'well'], ['lead-paint-testing', 'lead'], ['asbestos-testing', 'asbestos'],
  ['mold-testing', 'mould'], ['carbon-monoxide-testing', 'co'],
];
const US_TESTS = {
  radon: 'radon', 'well-water': 'well', 'lead-paint': 'lead', 'asbestos-vermiculite': 'asbestos', 'mold-iaq': 'mould',
};

/** '' is the general ending: a home energy audit (homes) or a building audit (buildings). */
export function topicOf(form, data = {}) {
  const c = text(data.context);
  if (form === 'building-audit-request') {
    const need = text(data.need);
    if (need === 'reporting' || need === 'incentive') return need;
    return text(data.timeline) === 'just-looking' ? 'looking' : '';
  }
  if (form === 'us-question') {
    if (c === 'us-cost' || c === 'us-find') return 'quote';
    if (c === 'us-planner') return 'plan';
    if (c === 'us-tests' || c === 'us-screener') return 'tests';
    return c.startsWith('us-test-') ? US_TESTS[c.slice('us-test-'.length)] || '' : '';
  }
  if (form !== 'audit-request' || c.startsWith('fr-')) return '';
  if (Object.hasOwn(CA_GUIDES, c)) return CA_GUIDES[c];
  for (const [slug, key] of CA_LOCAL) if (c.startsWith(`svc-${slug}-`) || c.startsWith(`area-${slug}-`)) return key;
  return '';
}

/** Where a form lands after it is sent. */
export const thanksPath = (form, data) => {
  const key = topicOf(form, data);
  return `/thanks/?sent=1${key ? `&for=${key}` : ''}`;
};

/** How each topic is named in a sentence ("your request about ..."), and its guide on the site it was sent from. */
export const TOPIC_NAMES = {
  radon: 'radon testing', well: 'well water testing', lead: 'lead paint testing', asbestos: 'asbestos or vermiculite testing',
  mould: 'mould or indoor air quality', co: 'carbon monoxide testing', wood: 'a wood stove or chimney inspection',
};
export const TOPIC_GUIDES = {
  radon: '/tests/radon/', well: '/tests/well-water/', lead: '/tests/lead-paint/', asbestos: '/tests/asbestos-vermiculite/',
  mould: '/tests/mold-iaq/', co: '/tests/carbon-monoxide/', wood: '/tests/wood-burning-inspection/',
};
