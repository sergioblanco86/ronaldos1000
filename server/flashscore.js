import { fixtureTeam } from './espn.js';

const round = {
  kickoff: Date.parse('2026-12-20T16:00:00Z'),
  home: 'Al Nassr', away: 'Al Kholood', id: 'SO689WUH',
  url: 'https://www.flashscoreusa.com/game/soccer/al-kholood-Mqs1WbFK/al-nassr-h4I89ZuE/?mid=SO689WUH',
};

export async function verifiedSecondHalfClock(fetcher, entry, now) {
  if (Math.abs(entry.kickoff - round.kickoff) > 6 * 3_600_000 ||
      fixtureTeam(entry.home) !== fixtureTeam(round.home) ||
      fixtureTeam(entry.away) !== fixtureTeam(round.away)) return null;
  try {
    const url = new URL(round.url);
    url.searchParams.set('live', String(Math.floor(now / 20_000)));
    const response = await fetcher(url, { cache: 'no-store', signal: AbortSignal.timeout(5_000) });
    if (!response.ok) return null;
    const html = await response.text();
    const payload = /window\.environment\s*=\s*(\{[^\n]*?\});/.exec(html)?.[1];
    const game = payload && JSON.parse(payload);
    if (game?.event_id_c !== round.id || game.eventStageId !== 13 ||
        fixtureTeam(game.participantsData?.home?.[0]?.name) !== fixtureTeam(round.home) ||
        fixtureTeam(game.participantsData?.away?.[0]?.name) !== fixtureTeam(round.away)) return null;
    const started = game.eventStageStartTime * 1_000;
    if (!Number.isFinite(started) || started < round.kickoff + 45 * 60_000 || started > now) return null;
    const clock = 45 + Math.ceil((now - started) / 60_000);
    if (clock > 110) return null;
    return { elapsed: Math.min(clock, 90), extra: Math.max(0, clock - 90), source: round.url };
  } catch {
    return null;
  }
}
