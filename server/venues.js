import published from '../data/venues.json' with { type: 'json' };
import { sameProviderFixture } from './espn.js';

const official = published.map((entry) => ({ ...entry, kickoff: Date.parse(entry.kickoff) }));

export function withVenue(match) {
  if (!match) return match;
  const confirmed = official.find((entry) => sameProviderFixture(entry, match))?.venue;
  return { ...match, venue: confirmed ?? match.venue ?? null };
}
