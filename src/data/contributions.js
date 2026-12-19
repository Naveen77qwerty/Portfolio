// One calendar year (January to December, so never more than 12 months) of GitHub contributions, as
// [date, count, level] triples (level 0-4, like GitHub's shades). The current year is fetched once at build time so
// the graph can draw on the very first frame; the other years are fetched in the browser when you pick them; the page then asks again in the
// browser (src/scripts/contributions.ts), so the graph keeps itself up to date between builds.
// If GitHub or the service is unreachable the build still works and the browser fills the graph in.
import { profile } from './profile.js';

export const user = new URL(profile.github).pathname.split('/').filter(Boolean)[0];
export const api = 'https://github-contributions-api.jogruber.de/v4/';

// The years offered beside the graph, newest first: from the year the GitHub account was made to this one.
export const firstYear = 2022;
export const thisYear = new Date().getFullYear();
export const years = Array.from({ length: thisYear - firstYear + 1 }, (_, i) => thisYear - i);

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

let cached;
export async function getContributions() {
  if (cached) return cached; // a failed fetch is not remembered, so the next page load tries again
  try {
    const res = await fetch(`${api}${user}?y=${thisYear}`, { signal: AbortSignal.timeout(5000) });
    const data = await res.json();
    const today = localToday();
    cached = data.contributions.filter((d) => d.date <= today).map((d) => [d.date, d.count, d.level]);
  } catch {
    return null;
  }
  return cached;
}
