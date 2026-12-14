import schedule from '../data/upcoming-fixtures.json' with { type: 'json' };
import { label, normalize } from './archive.js';
import { finalStatuses, liveStatuses } from './football.js';

const published = schedule.fixtures.map((match) => ({
  ...match,
  kickoff: Date.parse(match.kickoff),
  source: schedule.sources[match.source],
  status: 'NS',
}));

const teamKey = (team) => normalize(team).replace(/\b(fc|sc|club)\b/g, '').replace(/\s/g, '');
const pairing = (match) => [teamKey(match.home), teamKey(match.away)].sort().join('|');
const competitionKey = (name) => normalize(label(name === 'Super Cup' ? 'Saudi Super Cup' : name));
const fixtureWindow = 36 * 3_600_000;

function sameFixture(first, second) {
  if (first.id != null && first.id === second.id) return true;
  return Math.abs(first.kickoff - second.kickoff) < fixtureWindow &&
    competitionKey(first.competition) === competitionKey(second.competition) &&
    pairing(first) === pairing(second);
}

export function upcomingFixtures(matches, now) {
  const started = matches.filter(({ status }) => liveStatuses.has(status) || finalStatuses.has(status) || status === 'SUSP');
  const verified = published.filter((match) =>
    match.kickoff > now && !matches.some((record) => sameFixture(match, record)),
  );
  return [...matches, ...verified]
    .filter((match) => match.status === 'NS' && match.kickoff > now &&
      !started.some((record) => sameFixture(match, record)),
    )
    .sort((a, b) => a.kickoff - b.kickoff)
    .slice(0, 2)
    .map(({ home, away, kickoff, competition, source, ronaldoListed }) => ({
      home, away, kickoff, competition, source, ronaldoListed: ronaldoListed === true,
    }));
}
