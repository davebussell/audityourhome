/**
 * Page-level "checked" lines for the US site, built from the dates the metro research records carry, so a page never
 * claims one review date for records checked on different days (the US twin of src/lib/program-dates.ts, kept apart
 * from it on purpose). Audit programs and rebates each carry their own `checked`; income-qualified programs and local
 * rules don't, so they count as checked on US_VERIFIED_ISO, the date of the October research pass.
 */
import { METROS, US_VERIFIED_ISO, type Metro } from './data';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const parts = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m: m - 1, d };
};

/** "December 15, 2026" */
export function longDate(iso: string): string {
  const x = parts(iso);
  return `${MONTHS[x.m]} ${x.d}, ${x.y}`;
}

/** "on October 12, 2026" for one date, "between October 12 and December 15, 2026" for several. */
export function onOrBetween(isos: string[]): string {
  const ds = [...new Set(isos.filter(Boolean))].sort();
  if (ds.length === 0) return `on ${longDate(US_VERIFIED_ISO)}`;
  const a = parts(ds[0]);
  const b = parts(ds[ds.length - 1]);
  if (ds.length === 1) return `on ${longDate(ds[0])}`;
  return a.y === b.y
    ? `between ${MONTHS[a.m]} ${a.d} and ${MONTHS[b.m]} ${b.d}, ${b.y}`
    : `between ${longDate(ds[0])} and ${longDate(ds[ds.length - 1])}`;
}

type Kind = 'auditPrograms' | 'rebates' | 'incomeQualified' | 'localRules';

/** The `checked` date of every record of the given kinds in a metro (records without one count as US_VERIFIED_ISO). */
export function metroDates(m: Metro, kinds: Kind[] = ['auditPrograms', 'rebates']): string[] {
  return kinds.flatMap((k) => ((m.data[k] ?? []) as any[]).map((r) => (typeof r?.checked === 'string' && r.checked) || US_VERIFIED_ISO));
}

/** A record's own date, for the line under its card. */
export const recordChecked = (r: any): string => longDate((typeof r?.checked === 'string' && r.checked) || US_VERIFIED_ISO);

/** The newest date among the records, as an ISO date (for dateModified). */
export const latestISO = (isos: string[]): string => [...isos].sort().pop() ?? US_VERIFIED_ISO;

/** Every audit program and rebate record across the metros. */
export const ALL_RECORD_DATES = METROS.flatMap((m) => metroDates(m));
/** "between October 12 and December 15, 2026": the range the site-wide lines print. */
export const US_RECORDS_CHECKED = onOrBetween(ALL_RECORD_DATES);
