// Partner companies that receive AuditYourHome requests automatically.
//
// A request is forwarded ONLY to a partner with `agreed: true`: a company that has said, in writing,
// that it wants requests from us (and on what terms). Everyone else is listed here so the morning
// lead digest and Dave can see who has been sent leads by hand; their `agreed` stays false until
// they say yes. One request goes to one company, never more (the consent on every form says so).
//
// Matching, first hit wins, in the order below:
//   site      'ca' | 'us' | 'bu'          which site the request came from
//   forms     form names it takes         audit-request, heat-pump-quote, us-question, building-audit-request
//   postal    postal-code prefixes (FSA or first letters), or US ZIP prefixes
//   services  only these services (energy-audit, radon, heat-pump…; see WHO in core.mjs); empty = any
//   regions   the form's `region` / `area` / `province` values (e.g. 'bc', 'quebec', 'other-ontario', 'ON')
//
// To add a partner once they agree: set `agreed: true`, fill `email`, `postal` and/or `regions`, add the
// date and the terms in `note`, commit, deploy. Nothing else changes. `lang: 'fr'` sends the partner its
// copy of the request in French. A local partner listed ABOVE a wider one takes its own area first.
//
// 2026-11-28 (Dave: "enable the ability to have leads feed direct to ... energy auditors"): Energy Werx and
// Energie3R are on. Both had said in writing on 2026-11-18 that they want our requests (quoted in their notes).

export const PARTNERS = [
  {
    id: 'energy-werx',
    name: 'Energy Werx',
    email: 'info@ewx.ca',
    agreed: true,
    site: 'ca',
    forms: ['audit-request'],
    services: ['energy-audit'],
    regions: ['other-ontario', 'ottawa', 'kingston', 'peterborough', 'toronto', 'york-region', 'mississauga', 'brampton', 'hamilton', 'niagara', 'kitchener-waterloo', 'london', 'barrie-simcoe'],
    // Ontario's postal codes start with K, L, M, N or P: a request with no area chosen still matches.
    postal: ['K', 'L', 'M', 'N', 'P'],
    note: 'First two requests sent by hand 2026-11-12 (Thunder Bay, Simcoe/Grey), offered free. 2026-11-18: Leslie Payne (VP / service organization manager) asked for requests to go to info@ewx.ca ("Leads can go to info@ewx.ca"); told no cost. ON since 2026-11-28: every Ontario energy-audit request is forwarded automatically, free, one company per request. No paid terms yet.',
  },
  {
    id: 'energie3r',
    name: 'Energie3R',
    email: 'info@en3r.ca',
    agreed: true,
    lang: 'fr',
    site: 'ca',
    forms: ['audit-request'],
    services: ['energy-audit'],
    // Montréal and Laval only (postal codes starting with H) until they tell us how far they travel:
    // no `regions`, so a request from elsewhere in Quebec is still matched by hand.
    regions: [],
    postal: ['H'],
    note: "Rénoclimat's listed organization for Montréal. First request sent by hand 2026-11-12. 2026-11-18: Caroline Reeves (admin@en3r.ca) confirmed they contacted the homeowner and welcome more requests (« Au plaisir de recevoir d'autres demandes de votre part »); told no cost. ON since 2026-11-28 for H postal codes, in French. EnerGuide rates the whole building, not one unit of a duplex or triplex.",
  },
  {
    id: 'greener-homes-surrey',
    name: 'Greener Homes Inc. (Julia Pontual)',
    email: 'juliaenergyadvisor@gmail.com',
    agreed: false,
    site: 'ca',
    forms: ['audit-request'],
    services: ['energy-audit'],
    regions: [],
    postal: ['V3', 'V4'],
    note: 'Registered advisor in Surrey on Better Homes BC. First request sent by hand 2026-11-12, offered free; no agreement yet.',
  },
];
