/**
 * What each thank-you page says for a specific ask. Keys come from topicOf() in netlify/autoreply/topics.mjs, which the
 * forms and the automatic reply share, so the form, this page and the email name the same thing. Facts here are the ones
 * the linked guides state and source; change both together.
 */
import { SITES } from '../config/site';

export interface Ending {
  key: string;
  eyebrow: string;
  h1: string;
  lede: string;
  steps: { h: string; p: string }[];
  waitTitle?: string;
  wait: string[];
  links: { href: string; label: string }[];
}

const READ = 'A person reads every request, usually within one business day.';
const readStep = { h: 'We read your request', p: 'A person, not a bot, usually within one business day.' };
const from = (email: string) => `from ${email} (check your spam folder too)`;

/* ---------- audityourhome.ca ---------- */
interface Test {
  key: string;
  /** "Your request about ..." */
  about: string;
  /** Who a local test page promises */
  who: string;
  /** What to ask that person before booking */
  ask: string;
  /** The test guide's promise about the energy advisor's visit */
  visit: string;
  wait: string[];
  guide: { href: string; label: string };
}
const CA_TESTS: Test[] = [
  {
    key: 'radon', about: 'radon', who: 'one C-NRPP certified radon professional',
    ask: 'Say whether you want a test or a fix: measurement and mitigation are separate C-NRPP certifications.',
    visit: 'Tell the advisor whether you have a radon result. Air sealing can move radon either way, so it helps to know your number before that work.',
    wait: [
      'If the house has never been tested, you can start now with a long-term kit. It runs for at least 3 months, ideally in fall or winter.',
      'Place it on the lowest level you live in, away from windows, drafts and outside walls.',
      'If you have a result already, have the report ready. Health Canada’s guideline is 200 Bq/m³.',
    ],
    guide: { href: '/tests/radon/', label: 'How to test for radon' },
  },
  {
    key: 'well', about: 'well water', who: 'one water testing lab or treatment specialist',
    ask: 'Ask what the test covers. A bacteria test says nothing about nitrate, arsenic or metals.',
    visit: 'Tell the advisor the house is on a well. The water test itself goes through your province’s lab or an accredited one.',
    wait: [
      'Look up your province’s lab. In several provinces the bacteria test is free.',
      'Find any past results and the well record: depth, age and casing.',
      'If a result came back positive for bacteria, don’t drink the water untreated: boil it or use bottled water.',
    ],
    guide: { href: '/tests/well-water/', label: 'Well testing by province' },
  },
  {
    key: 'lead', about: 'lead paint', who: 'one hazardous materials testing firm',
    ask: 'Ask whether they test with lab samples or an XRF scan, and which surfaces they will check.',
    visit: 'Tell the advisor the year the house was built and what you plan to open or replace, so the lead check comes before that work.',
    wait: [
      'Don’t sand, scrape or use a heat gun on old paint until you know what’s in it.',
      'List the surfaces your project will disturb: window sashes, trim, doors, stairs, walls.',
      'A swab kit is a good first check on those surfaces. Swab a small notch that cuts through every layer of paint.',
    ],
    guide: { href: '/tests/lead-paint/', label: 'How lead paint testing works' },
  },
  {
    key: 'asbestos', about: 'asbestos or vermiculite', who: 'one hazardous materials testing firm',
    ask: 'Ask how many samples the space needs and which accredited lab reads them.',
    visit: 'The advisor’s attic inspection flags vermiculite. Sampling is a separate job for a licensed professional, and it comes before any attic work.',
    wait: [
      'Leave the material alone. Don’t sweep, vacuum, drill or take a sample yourself.',
      'Keep people out of the attic and hold off on insulation, pot lights or wiring there.',
      'Note when the house was built and what you saw: loose pebbly insulation, white duct wrap or 9 by 9 inch floor tiles.',
    ],
    guide: { href: '/tests/asbestos-vermiculite/', label: 'How sampling works' },
  },
  {
    key: 'mould', about: 'mould or indoor air', who: 'one indoor air quality investigator',
    ask: 'Ask how they will find where the moisture comes from, and whether you need air samples at all.',
    visit: 'The advisor’s moisture and ventilation checks look for the cause. Point out every damp, musty or foggy spot.',
    wait: [
      'Write down where and when you see condensation, smell must or find patches, and take photos.',
      'Check that bathroom and kitchen fans really vent outside.',
      'You can clean small patches, under about 11 square feet (1 m²) in total, with water and dish detergent. Wear gloves, goggles and an N95.',
    ],
    guide: { href: '/tests/mold-iaq/', label: 'When mould testing helps' },
  },
  {
    key: 'co', about: 'carbon monoxide', who: 'one certified professional for carbon monoxide testing',
    ask: 'Tell them which appliances burn fuel, and ask whether they check for exhaust spilling back into the house.',
    visit: 'With fuel-burning appliances in the house, the visit includes a combustion safety check. Confirm that when you book.',
    wait: [
      'If an alarm sounds, get everyone outside and call 911. Don’t wait for our reply.',
      'Check the date on the back of each CO alarm and replace any that has expired.',
      'List what burns fuel in the house: furnace, water heater, range, fireplace, stove.',
    ],
    guide: { href: '/tests/carbon-monoxide/', label: 'CO alarm rules by province' },
  },
];
const caReply = (p: string) => ({ h: 'You get a reply from Dave Bussell', p: `Dave runs AuditYourHome and replies ${from(SITES.ca.contactEmail)}. ${p}` });

export const CA_ENDINGS: Ending[] = [
  ...CA_TESTS.flatMap((t): Ending[] => [
    {
      key: t.key,
      eyebrow: 'Request received',
      h1: `Thanks. Your request about ${t.about} reached us.`,
      lede: `${READ} Here’s what happens next.`,
      steps: [
        readStep,
        caReply(`We introduce you to ${t.who} for your area, and tell you which programs apply.`),
        { h: 'You talk to them and decide', p: `${t.ask} You decide whether to go ahead, and you pay them for the work, not us.` },
      ],
      wait: t.wait,
      links: [t.guide, { href: '/tests/', label: 'All home tests' }],
    },
    {
      key: `visit-${t.key}`,
      eyebrow: 'Request received',
      h1: `Thanks. Your request about ${t.about} reached us.`,
      lede: `${READ} If you want help with ${t.about} only, and not an energy audit, say so when you hear from us.`,
      steps: [
        readStep,
        caReply('We introduce you to one licensed service organization that serves your area; one of its registered energy advisors does the visit.'),
        { h: 'You book the visit', p: t.visit },
      ],
      wait: t.wait,
      links: [t.guide, { href: '/how-it-works/#visit', label: 'What happens at the visit' }, { href: '/tests/', label: 'All home tests' }],
    },
  ]),
  {
    key: 'wood',
    eyebrow: 'Request received',
    h1: 'Thanks. Your request about a wood stove or chimney inspection reached us.',
    lede: `${READ} Here’s what happens next.`,
    steps: [
      readStep,
      caReply('We point you to the right kind of certified professional for your area, such as a WETT-certified inspector, and tell you which programs apply.'),
      { h: 'You book the inspection', p: 'Ask for a written quote that says what the inspection includes. If it’s for an insurer, ask the insurer first what it needs.' },
    ],
    wait: [
      'Find the label or manual for the stove, and note roughly when it was installed.',
      'Find the date of the last chimney sweep or inspection. The National Fire Code calls for one at least every 12 months.',
      'Make sure there’s a working carbon monoxide alarm near the stove and the bedrooms.',
    ],
    links: [{ href: '/tests/wood-burning-inspection/', label: 'What the inspection covers' }, { href: '/programs/', label: 'Rebates and programs' }],
  },
];

/* ---------- audityourhome.com ---------- */
const usReply = (p: string) => ({ h: 'You get a reply from Dave Bussell', p: `Dave runs AuditYourHome and replies ${from(SITES.us.contactEmail)}. ${p}` });
const US_READ = 'A person reads every message, usually within one business day.';
const usRead = { h: 'We read your message', p: 'A person, not a bot, usually within one business day.' };
const US_ONE = 'one certified energy auditor or contractor who serves your ZIP code';
const usTest = (key: string, about: string, who: string, href: string, label: string, wait: string[]): Ending => ({
  key,
  eyebrow: 'Message received',
  h1: `Thanks. Your question about ${about} reached us.`,
  lede: `${US_READ} Here’s what happens next.`,
  steps: [
    usRead,
    usReply(`We tell you ${who}. If we introduce you to a company, it’s one company only.`),
    { h: 'You choose who to call', p: 'Check the license or certification your state asks for, and get the price and what it covers in writing.' },
  ],
  wait,
  links: [{ href, label }, { href: '/tests/', label: 'All home tests' }],
});

export const US_ENDINGS: Ending[] = [
  {
    key: 'quote',
    eyebrow: 'Message received',
    h1: 'Thanks. Your question about your quote reached us.',
    lede: `${US_READ} Try not to sign anything until you’ve had your second opinion.`,
    steps: [
      usRead,
      usReply(`We introduce you to ${US_ONE} and tell you which utility programs apply.`),
      { h: 'You go over the quote with them', p: 'They didn’t write it, so ask what they would change, what’s missing and whether the size makes sense for your house.' },
    ],
    waitTitle: 'Before you sign',
    wait: [
      'Get the model numbers, what the price includes and the warranty terms in writing.',
      'For heating or cooling equipment, ask for the Manual J load calculation behind the size.',
      'Check your utility’s rules. Some rebates need a participating contractor or approval before the work starts.',
    ],
    links: [{ href: '/cost/', label: 'What audits cost by metro' }, { href: '/programs/', label: 'Rebates and programs' }, { href: '/find/', label: 'How to choose an auditor' }],
  },
  {
    key: 'plan',
    eyebrow: 'Message received',
    h1: 'Thanks. Your question about your plan reached us.',
    lede: `${US_READ} Here’s what happens next.`,
    steps: [
      usRead,
      usReply(`We introduce you to ${US_ONE} and tell you which utility programs apply.`),
      { h: 'You show them your plan', p: 'The plan is an estimate. A home energy audit measures the house, so the auditor can tell you which steps hold up and in what order.' },
    ],
    wait: [
      'Save the link to your plan. It’s what to show the auditor.',
      'Find your last 12 months of energy bills: electricity, and gas, oil or propane if you use them.',
      'Note the rooms that run hot or cold, drafty, humid or damp, and in which season.',
    ],
    links: [{ href: '/how-it-works/', label: 'How an audit works' }, { href: '/programs/', label: 'Rebates and programs' }, { href: '/cost/', label: 'What an audit costs' }],
  },
  {
    key: 'tests',
    eyebrow: 'Message received',
    h1: 'Thanks. Your question about home tests reached us.',
    lede: `${US_READ} Here’s what happens next.`,
    steps: [
      usRead,
      usReply('We tell you about the certified pros and programs that serve your area. If we introduce you to a company, it’s one company only.'),
      { h: 'You book the tests you need', p: 'Test before the work that would disturb the house. Lead and asbestos checks come before renovation, not after.' },
    ],
    wait: [
      'Find the year the house was built. It decides which tests matter most.',
      'List the work you’re planning: windows, attic, walls, heating, a sale or a purchase.',
      'Radon is the one test to do in any home, whatever its age.',
    ],
    links: [{ href: '/tests/', label: 'All home tests' }, { href: '/tests/screener/', label: 'Which tests does my home need?' }],
  },
  usTest('radon', 'radon testing', 'where to find certified radon testers and mitigators in your state', '/tests/radon/', 'How to test for radon', [
    'If you have a result already, have the number and the test dates ready.',
    'If you’re buying or selling, note your closing date and your inspection deadline.',
  ]),
  usTest('lead', 'lead paint', 'how to find certified lead inspectors and lead-safe firms in your state', '/tests/lead-paint/', 'How lead paint testing works', [
    'Don’t sand, scrape or use a heat gun on old paint until you know what’s in it.',
    'List the surfaces your project will disturb: windows, trim, doors, stairs, walls.',
  ]),
  usTest('asbestos', 'asbestos or vermiculite', 'where to find accredited asbestos professionals in your state', '/tests/asbestos-vermiculite/', 'How sampling works', [
    'Leave the material alone. Don’t sweep, vacuum, drill or take a sample yourself.',
    'Hold off on attic or renovation work that would touch it.',
  ]),
  usTest('well', 'well water testing', 'where to find certified drinking-water labs, and auditors who serve your area', '/tests/well-water/', 'How to test well water', [
    'Find any past results and what you know about the well: depth, age and casing.',
    'Write down any change in taste, color or smell, and when it started.',
  ]),
  usTest('mould', 'mold or a damp house', 'about certified auditors and, where your state licenses them, mold professionals who serve your area', '/tests/mold-iaq/', 'When mold testing helps', [
    'Write down where and when you see condensation, smell must or find patches, and take photos.',
    'Check that bathroom and kitchen fans really vent outside.',
  ]),
];

/* ---------- audityourbuilding.com ---------- */
const buReply = (p: string) => ({ h: 'You get a reply from Dave Bussell', p: `Dave runs AuditYourBuilding and replies by email, so check your spam folder too. ${p}` });
const BU_FIRM = 'one engineering firm or energy consultant that serves your area';

export const BU_ENDINGS: Ending[] = [
  {
    key: 'reporting',
    eyebrow: 'Request received',
    h1: 'Thanks. Your request about energy reporting reached us.',
    lede: `${READ} Here’s what happens next.`,
    steps: [
      readStep,
      buReply(`We introduce you to ${BU_FIRM}.`),
      { h: 'You talk through the report', p: 'Tell them which rule you think applies and the deadline. Reporting is not an audit, so you can do the report without booking one.' },
    ],
    wait: [
      'Look up the rule for your province and city: who has to report, the floor area it starts at and the deadline.',
      'Gather a full calendar year of utility bills for every energy source the building uses.',
      'Find the building’s gross floor area and any notice you have received.',
      'Most provincial and city programs ask you to report through ENERGY STAR Portfolio Manager. Check whether the building already has an account.',
    ],
    links: [{ href: '/reporting-rules/', label: 'Reporting rules and deadlines' }, { href: '/commercial-energy-audit/', label: 'Find your city' }],
  },
  {
    key: 'incentive',
    eyebrow: 'Request received',
    h1: 'Thanks. Your request about an incentive reached us.',
    lede: `${READ} Many programs only pay for work they approved first, so check before you sign for an audit or an upgrade.`,
    steps: [
      readStep,
      buReply(`We introduce you to ${BU_FIRM}.`),
      { h: 'You go over the application', p: 'Ask the firm whether it files the application, what the program needs from you and when the work can start.' },
    ],
    wait: [
      'Find the electricity and gas account numbers for the building, for the program’s own form. Most programs are run by a utility and are for its customers. Don’t send them to us.',
      'Gather the last 12 months of utility bills. Some programs ask for a minimum yearly use.',
      'Have any earlier audit, study or contractor quote ready.',
    ],
    links: [{ href: '/incentives/', label: 'Programs by province' }, { href: '/audit-levels/', label: 'The three audit levels' }],
  },
  {
    key: 'looking',
    eyebrow: 'Request received',
    h1: 'Thanks. No rush, since you’re just looking for now.',
    lede: 'A person reads every request and replies by email, usually within one business day. If you’d rather not hear from a firm yet, say so in your reply.',
    steps: [
      readStep,
      buReply(`The next step is usually an introduction to ${BU_FIRM}. Say so if you want to wait.`),
      { h: 'You decide when', p: 'Nothing is booked. When you’re ready, the firm talks through the building with you and you decide whether to go ahead.' },
    ],
    waitTitle: 'Good places to start',
    wait: [
      'Read what each audit level covers, so you know what to ask for.',
      'Check whether your building has to report its energy use, and by when.',
      'See which programs would pay part of the cost, and which need approval first.',
    ],
    links: [{ href: '/audit-levels/', label: 'The three audit levels' }, { href: '/reporting-rules/', label: 'Reporting rules' }, { href: '/incentives/', label: 'Incentives' }],
  },
];
