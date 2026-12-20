import { normalize } from './archive.js';
import { sameProviderFixture } from './espn.js';
import broadcasts from '../data/broadcasts.json' with { type: 'json' };

const calendar = broadcasts.map((entry) => ({ ...entry, kickoff: Date.parse(entry.kickoff) }));
const guides = new Map([
  ['liga saudi', 'https://www.spl.com.sa/en/news/where-to-watch'],
  ['champions de asia elite', 'https://www.the-afc.com/en/club/afc_champions_league_elite/where_to_watch.html/'],
]);

export function withBroadcasts(match) {
  if (!match) return match;
  const entry = calendar.find((row) => sameProviderFixture(row, match));
  const guide = guides.get(normalize(match.competition)) ?? match.watch;
  return { ...match, broadcast: { countries: entry?.countries ?? {}, directory: entry?.directory, guide } };
}
