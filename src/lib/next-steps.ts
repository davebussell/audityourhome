/**
 * Directional "what to do next" steps for pages that otherwise only inform (Dave, 2026-12-08: "more directional in terms of telling
 * people what to do rather than just hard information"). Every step is built from the same data the page prints: a province's
 * booking route (lib/find.ts), the provider records, the heat pump pages. Don't type a price, a count or a deadline here.
 */
import { bookingFor } from './find';
import { CA_REGIONS } from './heatpumps';
import type { Provider } from './data';

export interface Step { t: string; d: string; href?: string; label?: string }

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** A Canadian city page: plan first, the evaluation only where it earns its place, then quotes and the rebate. */
/** A province page: the same four steps, pointed at the province's own pages. */
export function provinceNextSteps(prov: { slug: string; name: string }): Step[] {
  return cityNextSteps({ name: prov.name, slug: '', provSlug: prov.slug, provName: prov.name });
}

export function cityNextSteps(city: { name: string; slug: string; provSlug: string; provName: string }): Step[] {
  const evalHref = city.slug ? `/services/home-energy-audit/${city.slug}/` : '/find/';
  const evalLabel = city.slug ? `Evaluations in ${city.name}` : 'Find an energy advisor';
  const progHref = city.slug ? `/provinces/${city.provSlug}/` : '#programs';
  const b = bookingFor(city.provSlug);
  const hp = CA_REGIONS.find((r) => r.slug === city.provSlug);
  const steps: Step[] = [
    {
      t: 'Start with the free plan',
      d: `Six short questions about your house in ${city.name}. It tells you which upgrades pay back here and which rebates they open, before you spend anything.`,
      href: '/plan/', label: 'Get your plan',
    },
  ];
  if (b?.optional) {
    steps.push({
      t: 'Skip the evaluation unless you want the numbers',
      d: `${city.provName}'s main program no longer requires an EnerGuide evaluation before the work. Book one if you want a measured heat loss and a blower door test to size the upgrades. Cost: ${lowerFirst(b.cost)}.`,
      href: evalHref, label: evalLabel,
    });
  } else if (b) {
    steps.push({
      t: 'Book the EnerGuide evaluation before any work starts',
      d: `Rebates that need an evaluation need it done first: work finished before the first visit does not count. How booking works in ${city.provName}: ${lowerFirst(b.route)}. Cost: ${lowerFirst(b.cost)}.`,
      href: evalHref, label: evalLabel,
    });
  }
  steps.push({
    t: 'Get three written quotes for the first upgrade on your plan',
    d: hp
      ? 'Ask for model numbers on every quote, so you can compare like with like and check rebate eligibility yourself. For a heat pump, our picks name the systems to ask for in your climate zone.'
      : 'Ask for model numbers on every quote, so you can compare like with like and check rebate eligibility yourself.',
    href: hp ? `/heat-pumps/${hp.slug}/` : '/heat-pumps/', label: hp ? `Heat pumps in ${hp.name}` : 'Heat pumps',
  });
  steps.push({
    t: 'Check the rebate rules before you sign',
    d: `Some programs need pre-approval or a participating contractor, and deadlines change. Read the current rules for ${city.provName} with the quote in hand.`,
    href: progHref, label: `${city.provName} programs`,
  });
  return steps;
}

export interface ProviderChoice { goal: string; pick: string; names: { name: string; slug: string; extra?: string }[]; ask?: string }
/**
 * Choosing between the providers on an Ontario directory page, by what the reader is trying to do. The records don't support
 * placing one approved company above another (none of them publishes a price), so this sorts by goal and says what to ask.
 */
export function providerChoices(list: Provider[]): ProviderChoice[] {
  const hrs = list.filter((p) => p.hrsApproved);
  const priced = list.filter((p) => p.pricing);
  const nonprofit = list.filter((p) => p.type === 'non-profit');
  const nm = (p: Provider, extra?: string) => ({ name: p.name, slug: p.slug, extra });
  const out: ProviderChoice[] = [];
  out.push({
    goal: "You want Ontario's Home Renovation Savings rebates",
    pick: hrs.length
      ? `Choose from ${hrs.length === 1 ? 'the one company' : `these ${hrs.length}`} whose assessments qualify. No other choice gets you the $600 or the assessment-path rebates.`
      : 'No provider listed for this area is on the approved list. See the seven that are before you book.',
    names: hrs.map((p) => nm(p, p.hrsVia ? `through ${p.hrsVia}` : undefined)),
    ask: hrs.length > 1 ? 'Call two. Ask each for the price of both visits in writing, the first available date, and whether the follow-up visit is included.' : undefined,
  });
  out.push({
    goal: 'You are not claiming that rebate and want to know the price up front',
    pick: priced.length
      ? `Start with ${priced.length === 1 ? 'the provider that publishes its price' : 'the providers that publish their prices'}.`
      : 'None of the providers here publishes a price, so get it in writing from two of them before you book.',
    names: priced.map((p) => nm(p, `${p.pricing!.preRetrofit} first visit, ${p.pricing!.postRetrofit} follow-up`)),
  });
  if (nonprofit.length) {
    const nonHrs = nonprofit.filter((p) => !p.hrsApproved).length;
    out.push({
      goal: 'You would rather use a non-profit',
      pick: nonHrs === nonprofit.length
        ? `${nonprofit.length === 1 ? 'This one serves' : 'These serve'} the area. ${nonprofit.length === 1 ? 'Its' : 'Their'} assessments do not qualify for the $600 rebate.`
        : `${nonprofit.length === 1 ? 'This one serves' : 'These serve'} the area.`,
      names: nonprofit.map((p) => nm(p)),
    });
  }
  return out;
}
