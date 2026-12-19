// The last year of GitHub contributions, as [date, count, level] triples (level 0-4, like GitHub's shades).
// Fetched once at build time so the graph can draw on the very first frame; the page then asks again in the
// browser (src/scripts/contributions.ts), so the graph keeps itself up to date between builds.
// If GitHub or the service is unreachable the build still works and the browser fills the graph in.
import { profile } from './profile.js';

export const user = new URL(profile.github).pathname.split('/').filter(Boolean)[0];
export const api = 'https://github-contributions-api.jogruber.de/v4/';

let cached;
export async function getContributions() {
  if (cached) return cached; // a failed fetch is not remembered, so the next page load tries again
  try {
    const res = await fetch(`${api}${user}?y=last`, { signal: AbortSignal.timeout(5000) });
    const data = await res.json();
    cached = data.contributions.map((d) => [d.date, d.count, d.level]);
  } catch {
    return null;
  }
  return cached;
}
