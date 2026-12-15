/** One honest date line for the Canadian program data: the range of each program's lastVerified in programs.json.
 *  Used by the footers, the program trackers and the local switcher, so they never claim a single review date the data doesn't back. */
import programs from '../data/programs.json';

const dates = (programs as { lastVerified: string }[]).map((p) => p.lastVerified).filter(Boolean).sort();
export const PROGRAMS_CHECKED_FROM_ISO = dates[0];
export const PROGRAMS_CHECKED_TO_ISO = dates[dates.length - 1];

const EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const parts = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return { y, m: m - 1, d }; };

function rangeEn(a: string, b: string) {
  const x = parts(a), y = parts(b);
  if (a === b) return `${EN[x.m]} ${x.d}, ${x.y}`;
  return x.y === y.y ? `${EN[x.m]} ${x.d} and ${EN[y.m]} ${y.d}, ${y.y}` : `${EN[x.m]} ${x.d}, ${x.y} and ${EN[y.m]} ${y.d}, ${y.y}`;
}
function rangeFr(a: string, b: string) {
  const day = (d: number) => (d === 1 ? '1er' : String(d));
  const x = parts(a), y = parts(b);
  if (a === b) return `le ${day(x.d)} ${FR[x.m]} ${x.y}`;
  return x.y === y.y ? `entre le ${day(x.d)} ${FR[x.m]} et le ${day(y.d)} ${FR[y.m]} ${y.y}` : `entre le ${day(x.d)} ${FR[x.m]} ${x.y} et le ${day(y.d)} ${FR[y.m]} ${y.y}`;
}

/** "September 28 and December 9, 2026" (reads after "between") */
export const PROGRAMS_CHECKED_EN = rangeEn(PROGRAMS_CHECKED_FROM_ISO, PROGRAMS_CHECKED_TO_ISO);
/** "entre le 28 septembre et le 9 décembre 2026" */
export const PROGRAMS_CHECKED_FR = rangeFr(PROGRAMS_CHECKED_FROM_ISO, PROGRAMS_CHECKED_TO_ISO);
