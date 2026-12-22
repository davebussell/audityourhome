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

/**
 * A program page's meta description names its check date only through a token filled from the record's own date:
 * `{checked}` in programs.json (filled with lastVerified written out, "December 15, 2026") and `{verifie}` in
 * fr/programmes.json (filled with the record's `verifie`). So the description can't disagree with the page's "Checked by"
 * line, as five did on 2026-12-16 ("Verified October 8, 2026" on pages re-read December 15). A check date typed into a
 * description by hand ("verified October 8, 2026", "vérifié le 8 octobre 2026") fails the build. Other dates (when a
 * program changed, from when installs count) are facts about the program and stay as written.
 */
const HAND_CHECK_EN = new RegExp(`\\b(?:verified|checked)\\b[^.;)]{0,40}?\\b(?:${EN.join('|')}) \\d{1,2}, \\d{4}`, 'i');
const HAND_CHECK_FR = new RegExp(`vérifi\\S*[^.;)]{0,40}?\\b\\d{1,2}(?:er)? (?:${FR.join('|')}) \\d{4}`, 'i');

export function withCheckDate(text: string, checked: string, where: string, lang: 'en' | 'fr' = 'en'): string {
  const hand = (lang === 'fr' ? HAND_CHECK_FR : HAND_CHECK_EN).exec(text);
  if (hand) {
    const token = lang === 'fr' ? '{verifie}' : '{checked}';
    throw new Error(`${where}: the description types a check date by hand ("${hand[0]}"). Write ${token} instead, so it follows the record's date.`);
  }
  return text.split(lang === 'fr' ? '{verifie}' : '{checked}').join(checked);
}
