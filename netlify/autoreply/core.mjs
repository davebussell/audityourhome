// Auto-reply and routing for AuditYourHome's three sites. Pure functions: no network, so they can be tested.
// netlify/functions/submission-created.mjs calls plan() and sends what it returns through Resend.

import { PARTNERS } from './partners.mjs';
import { topicOf, TOPIC_NAMES, TOPIC_GUIDES } from './topics.mjs';

// Dave, 2026-11-28: "use the .com to reply to all three sites". Every acknowledgement and partner forward goes out
// from contact@audityourhome.com, and replies come back to it (a Google Group that reaches Dave and team@clickshift.ca).
// Two things must be true before this is deployed, or nothing at all is sent: audityourhome.com is verified in Resend
// (a send from an unverified domain is refused), and each of the three Netlify projects has a RESEND_API_KEY that
// covers that domain. Until 2026-11-28 the Canadian site sent from contact@audityourhome.ca, the US site sent through
// that domain too, and the building site was switched off.
const SENDER = 'contact@audityourhome.com';
export const SITES = {
  'audityourhome.ca': {
    key: 'ca', live: true, brand: 'AuditYourHome', url: 'https://audityourhome.ca',
    from: `AuditYourHome <${SENDER}>`, replyTo: SENDER,
  },
  'audityourhome.com': {
    key: 'us', live: true, brand: 'AuditYourHome', url: 'https://audityourhome.com',
    from: `AuditYourHome <${SENDER}>`, replyTo: SENDER,
  },
  'audityourbuilding.com': {
    key: 'bu', live: true, brand: 'AuditYourBuilding', url: 'https://audityourbuilding.com',
    from: `AuditYourBuilding <${SENDER}>`, replyTo: SENDER,
  },
};

// Only a fallback: every site above names its own replyTo.
export const REPLY_TO = 'dave@clickshift.ca';
export const SIGNOFF = 'Dave Bussell';
const FORMS = ['audit-request', 'heat-pump-quote', 'us-question', 'building-audit-request'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const clean = (v, max = 400) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const firstName = (name) => clean(name, 80).split(/\s+/)[0] || '';
// What each service's company is called (mirrors `who` in SERVICES, src/lib/account/catalog.ts).
const WHO = {
  'energy-audit': 'registered energy advisor',
  insulation: 'insulation or air-sealing contractor',
  'heat-pump': 'heating and cooling contractor',
  'windows-doors': 'window and door installer',
  'water-heater': 'plumbing or water heater contractor',
  ventilation: 'ventilation contractor',
  radon: 'C-NRPP certified radon professional',
  'mould-air': 'indoor air quality investigator',
  'wood-stove': 'WETT-certified inspector',
  'well-water': 'water treatment specialist',
  'asbestos-lead': 'hazardous materials testing firm',
};
const CONTEXT_SERVICE = [
  [/energy-audit|energuide|provider-/, 'energy-audit'],
  [/lead-paint|asbestos|vermiculite/, 'asbestos-lead'],
  [/radon/, 'radon'],
  [/mou?ld|air-quality|iaq/, 'mould-air'],
  [/heat-pump|furnace|air-condition/, 'heat-pump'],
  [/insulation|air-seal/, 'insulation'],
  [/window|door/, 'windows-doors'],
  [/water-heater/, 'water-heater'],
  [/ventilation|hrv|erv/, 'ventilation'],
  [/wood|wett|stove/, 'wood-stove'],
  [/well-water|well/, 'well-water'],
];
/** The service a request is about: the form's `service` field, else read from its `context` (e.g. svc-lead-paint-testing-peterborough). */
export function serviceOf(form, data) {
  if (form === 'heat-pump-quote') return 'heat-pump';
  if (form === 'building-audit-request') return 'building';
  const s = clean(data.service);
  if (WHO[s] || s === 'other') return s;
  const c = clean(data.context).toLowerCase();
  for (const [re, v] of CONTEXT_SERVICE) if (re.test(c)) return v;
  return c && !c.startsWith('fr-') ? 'other' : 'energy-audit';
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function siteFor(siteUrl) {
  try {
    const host = new URL(siteUrl).hostname.replace(/^www\./, '');
    return SITES[host] ?? null;
  } catch {
    return null;
  }
}

export function isFrench(data) {
  return clean(data.context).startsWith('fr-') || /^Demande d/i.test(clean(data.subject)) || clean(data.langue) === 'fr';
}

/** The one agreed partner for this request, or null. */
export function matchPartner(siteKey, form, data, partners = PARTNERS) {
  const postal = clean(data.postal || data.zip, 12).toUpperCase().replace(/\s+/g, '');
  const region = clean(data.region || data.area || data.province, 40).toLowerCase();
  return (
    partners.find(
      (p) =>
        p.agreed &&
        EMAIL.test(p.email || '') &&
        p.site === siteKey &&
        (p.forms || []).includes(form) &&
        (!(p.services || []).length || p.services.includes(serviceOf(form, data))) &&
        (((p.postal || []).length && postal && p.postal.some((x) => postal.startsWith(String(x).toUpperCase()))) ||
          ((p.regions || []).length && region && p.regions.map((r) => String(r).toLowerCase()).includes(region))),
    ) ?? null
  );
}

function render(paragraphs, brand, url) {
  const text = paragraphs.join('\n\n');
  const html =
    `<div style="font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:16px;line-height:1.55;color:#1d2a24;max-width:560px">` +
    paragraphs.map((p) => `<p style="margin:0 0 14px">${esc(p).replace(/\n/g, '<br>')}</p>`).join('') +
    `<p style="margin:18px 0 0;font-size:13px;color:#5b6b63"><a href="${url}" style="color:#5b6b63">${esc(brand)}</a></p></div>`;
  return { text, html };
}

function homeownerMessage(site, form, data, partner) {
  const fr = isFrench(data);
  const hi = firstName(data.name);
  const where = clean(data.postal || data.zip, 12).toUpperCase();
  if (fr) {
    const ea = serviceOf(form, data) === 'energy-audit';
    const aOrg = ea ? 'un organisme de conseillers en efficacité énergétique' : 'une entreprise qualifiée';
    const oneOrg = ea ? 'un seul organisme de conseillers en efficacité énergétique' : 'une seule entreprise qualifiée';
    const p = [
      hi ? `Bonjour ${hi},` : 'Bonjour,',
      "Merci pour votre demande sur AuditYourHome.ca. Nous l'avons bien reçue.",
      partner
        ? `Nous l'avons transmise à ${partner.name}, ${aOrg} qui dessert votre secteur. C'est la seule entreprise qui la voit. Ils vous contacteront pour prendre rendez-vous, habituellement en un jour ouvrable.`
        : `Prochaine étape : nous la transmettons à ${oneOrg} qui dessert votre secteur (c'est la seule entreprise qui la voit), habituellement en un jour ouvrable. Nous vous écrirons pour vous dire de qui il s'agit.`,
      `En attendant, votre plan gratuit : ${site.url}/fr/planificateur/`,
      "Si quelque chose change, répondez simplement à ce courriel.",
      `${SIGNOFF}\nAuditYourHome.ca`,
    ];
    return { subject: 'Nous avons bien reçu votre demande', ...render(p, site.brand, site.url) };
  }

  const opener = hi ? `Hi ${hi},` : 'Hi,';
  const topic = topicOf(form, data);
  const reply = (subject, paragraphs) => ({
    subject,
    ...render([opener, ...paragraphs.filter(Boolean), `${SIGNOFF}\n${site.brand}`], site.brand, site.url),
  });
  if (form === 'us-question' && !partner) return usReply(site, topic, reply);
  if (form === 'building-audit-request' && !partner) return buildingReply(site, topic, reply);

  // The wording follows what the page the person used promised: a test guide promises a registered energy advisor with that
  // test on the list, a local test page promises the right professional, and every other page promises an energy advisor.
  // serviceOf() stays the routing key and is only the wording key when the form itself names a service.
  const svc = serviceOf(form, data);
  const named = form === 'audit-request' && !clean(data.service);
  const visit = named && topic.startsWith('visit-') ? topic.slice('visit-'.length) : '';
  const about = named ? TOPIC_NAMES[visit || topic] || 'a home energy audit' : '';
  const advisor = named && (!topic || visit !== '');
  const company =
    svc === 'building' ? 'engineering firm or energy consultant'
      : advisor ? WHO['energy-audit']
        : named ? SPECIALIST[topic]
          : form === 'heat-pump-quote' && site.key === 'us' ? 'heat pump installer'
            : WHO[svc] || 'company that does this kind of work';
  const fsa = where.replace(/\s+/g, '').slice(0, 3);
  const area = fsa ? ` near ${fsa}` : ' in your area';
  const guide = named ? TOPIC_GUIDES[visit || topic] : '';
  return reply(named && (visit || topic) ? `We got your request about ${about}` : 'We got your request', [
    `Thanks for your request${about ? ` about ${about}` : form === 'heat-pump-quote' ? ' about a heat pump' : ''} through ${site.brand}. It reached us, and here's what happens next.`,
    partner
      ? `We've passed it to ${partner.name}, a ${company} who serves your area${fsa ? ` (${fsa})` : ''}. They're the only company that sees it. They'll contact you to book, usually within one business day.`
      : `We pass it to one ${company}${area}. That's the only company that sees it. We do this by hand, usually within one business day, and we'll email you to say who it is.`,
    advisor || svc === 'energy-audit'
      ? `The visit: the advisor walks through the house, runs a blower-door test and leaves you with an EnerGuide report: your home's rating and the upgrades worth doing, which is what most rebates ask for.`
      : '',
    visit ? `If ${about} is all you want, without the energy audit, reply to this email and say so.` : '',
    guide ? `While you wait, our guide covers what to do before anyone visits: ${site.url}${guide}` : `While you wait, your free plan is here: ${site.url}/plan/`,
    'If anything changes, just reply to this email.',
  ]);
}

/** The company a local test page promises, by topic (the audit-request form has no service field). */
const SPECIALIST = {
  radon: WHO.radon,
  well: 'water testing lab or treatment specialist',
  lead: WHO['asbestos-lead'],
  asbestos: WHO['asbestos-lead'],
  mould: WHO['mould-air'],
  co: 'certified professional who does carbon monoxide testing',
  wood: WHO['wood-stove'],
};

/** audityourhome.com's question form. What each reply promises is what the page with the form says. */
function usReply(site, topic, reply) {
  const read = 'We read every one ourselves.';
  const one = `one certified energy auditor or contractor who serves your area (that's the only company that sees your request)`;
  const plan = `In the meantime, your free plan is here: ${site.url}/plan/`;
  if (topic === 'quote') {
    return reply('We got your question about your quote', [
      `Thanks for asking about your quote through ${site.brand}. ${read} Within one business day we'll introduce you to ${one}, so you can go over the quote with someone who didn't write it, and tell you which utility programs apply.`,
      `If you haven't sent them yet, reply with the price, what it includes and any model numbers. Please leave out account and payment details.`,
      `If the quote is for an audit, compare it with the prices we found by metro: ${site.url}/cost/`,
    ]);
  }
  if (topic === 'plan') {
    return reply('We got your question about your plan', [
      `Thanks for sending your question about your plan through ${site.brand}. ${read} Within one business day we'll introduce you to ${one} and tell you which utility programs apply.`,
      `Keep the link to your plan: it's what to show the auditor. If you lost it, you can redo it here: ${site.url}/plan/`,
    ]);
  }
  if (topic === 'tests') {
    return reply('We got your question about home tests', [
      `Thanks for your question about home tests through ${site.brand}. ${read} Within one business day we'll reply with the certified pros and programs that serve your area. If we introduce you to a company, it's one company only.`,
      `In the meantime, what each test involves is here: ${site.url}/tests/`,
    ]);
  }
  if (TOPIC_NAMES[topic]) {
    const name = topic === 'mould' ? 'mold or indoor air quality' : TOPIC_NAMES[topic];
    return reply(`We got your question about ${name}`, [
      `Thanks for your question about ${name} through ${site.brand}. ${read} Within one business day we'll reply with where to find certified help for it in your area. If we introduce you to a company, it's one company only.`,
      `In the meantime, our guide is here: ${site.url}${TOPIC_GUIDES[topic]}`,
    ]);
  }
  return reply('We got your question', [
    `Thanks for your request through ${site.brand}. ${read} Within one business day we'll introduce you to ${one} and tell you which utility programs apply.`,
    plan,
  ]);
}

/** audityourbuilding.com's request form, by what the person said they need. */
function buildingReply(site, topic, reply) {
  const firm = 'one engineering firm or energy consultant that serves your area';
  const hand = `That's the only firm that sees it. We do this by hand, usually within one business day, and we'll email you to say who it is.`;
  const changes = 'If anything changes, just reply to this email.';
  if (topic === 'reporting') {
    return reply('We got your request about energy reporting', [
      `Thanks for asking about energy reporting through ${site.brand}. It reached us, and here's what happens next.`,
      `We pass it to ${firm} and say that reporting is what you need help with. ${hand}`,
      `While you wait, look up the rule and the deadline for your building: ${site.url}/reporting-rules/`,
      'If you have had a notice, reply with the deadline on it so we can pass that on.',
    ]);
  }
  if (topic === 'incentive') {
    return reply('We got your request about an incentive', [
      `Thanks for asking about an incentive or loan application through ${site.brand}. It reached us, and here's what happens next.`,
      `We pass it to ${firm} and say that the application is what you need help with. ${hand}`,
      `Many programs only pay for work approved before it starts, so hold off on signing for an audit or an upgrade until you have checked. The programs we know of, by province: ${site.url}/incentives/`,
      changes,
    ]);
  }
  if (topic === 'looking') {
    return reply('We got your request', [
      `Thanks for writing to ${site.brand}. You said you're just looking for now, so there's no rush.`,
      `The next step is usually an introduction to ${firm}. If you'd rather not hear from a firm yet, reply to this email and say so.`,
      `Until then, what each audit level covers: ${site.url}/audit-levels/`,
      `And the programs that pay for part of it: ${site.url}/incentives/`,
    ]);
  }
  return reply('We got your request', [
    `Thanks for your building audit request through ${site.brand}. It reached us, and here's what happens next.`,
    `We pass it to ${firm}. ${hand}`,
    `While you wait, this is what each of the three audit levels covers: ${site.url}/audit-levels/`,
    changes,
  ]);
}

function partnerMessage(site, form, data, partner) {
  if (partner.lang === 'fr') return partnerMessageFr(site, data, partner);
  const rows = [
    ['Name', data.name],
    ['Email', data.email],
    ['Phone', data.phone],
    ['Postal / ZIP code', data.postal || data.zip],
    ['Area', data.region || data.area || data.province || data.city],
    ['Building', data.building || data.home || data.building_type],
    ['Service', data.service || data.project || data.need],
    ['Timeline', data.timeline],
    ['Heating now', data.heating],
    ['Ducts', data.ducts],
    ['Organization', data.organization],
    ['Floor area', data.floor_area],
    ['What they wrote', data.message],
  ].filter(([, v]) => clean(v));
  const p = [
    `Hello ${partner.name} team,`,
    `A new request from ${site.brand} (${site.url}). The homeowner agreed on our form that we share it with one company serving their area, and that's you. Please contact them directly, ideally within one business day.`,
    rows.map(([k, v]) => `${k}: ${clean(v, 1000)}`).join('\n'),
    `Reply to this email once you've reached them, or if you can't take it, so we can pass it to someone else. There's no charge.`,
    `${SIGNOFF}\n${site.brand}`,
  ];
  const where = clean(data.postal || data.zip, 12).toUpperCase();
  return { subject: `New ${site.brand} request${where ? ` in ${where}` : ''}: ${clean(data.name, 60) || 'homeowner'}`, ...render(p, site.brand, site.url) };
}

function partnerMessageFr(site, data, partner) {
  const rows = [
    ['Nom', data.name],
    ['Courriel', data.email],
    ['Téléphone', data.phone],
    ['Code postal', data.postal || data.zip],
    ['Secteur', data.region || data.area || data.province || data.city],
    ['Bâtiment', data.building || data.home || data.building_type],
    ['Service demandé', data.service || data.project || data.need],
    ['Échéancier', data.timeline],
    ['Chauffage actuel', data.heating],
    ['Message', data.message],
  ].filter(([, v]) => clean(v));
  const p = [
    `Bonjour à l'équipe ${partner.name},`,
    `Voici une nouvelle demande reçue sur ${site.brand} (${site.url}). Dans notre formulaire, le propriétaire a accepté que sa demande soit transmise à une seule entreprise qui dessert son secteur, et c'est vous. Merci de communiquer directement avec lui, idéalement en un jour ouvrable.`,
    rows.map(([k, v]) => `${k} : ${clean(v, 1000)}`).join('\n'),
    `Répondez à ce courriel une fois le contact établi, ou si vous ne pouvez pas prendre la demande, pour que nous la transmettions à quelqu'un d'autre. Il n'y a aucuns frais.`,
    `${SIGNOFF}\n${site.brand}`,
  ];
  const where = clean(data.postal || data.zip, 12).toUpperCase();
  return { subject: `Nouvelle demande ${site.brand}${where ? ` (${where})` : ''} : ${clean(data.name, 60) || 'propriétaire'}`, ...render(p, site.brand, site.url) };
}

/**
 * What to send for one verified Netlify Forms submission (the `payload` of the submission-created event).
 * Returns [] when this site isn't live, the form isn't one we answer, or there's no usable email.
 */
export function plan(payload, partners = PARTNERS) {
  const site = siteFor(payload?.site_url);
  const form = payload?.form_name;
  const data = payload?.data ?? {};
  const email = clean(data.email || payload?.email, 200);
  if (!site || !site.live || !FORMS.includes(form) || !EMAIL.test(email)) return [];
  if (clean(data['bot-field'])) return [];

  // Every form asks consent to share the request with ONE company (the US forms since 2026-11-22), so all can be routed.
  const partner = matchPartner(site.key, form, data, partners);
  const replyTo = site.replyTo || REPLY_TO;
  const out = [{ kind: 'homeowner', from: site.from, to: email, reply_to: replyTo, ...homeownerMessage(site, form, data, partner) }];
  if (partner) {
    out.push({ kind: 'partner', from: site.from, to: partner.email, reply_to: replyTo, cc: replyTo, partner: partner.id, ...partnerMessage(site, form, data, partner) });
  }
  return out;
}
