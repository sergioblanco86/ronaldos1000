import { fixtureTeam } from './espn.js';
import { verifiedSecondHalfClock } from './flashscore.js';

const origin = 'https://www.fotmob.com';
const clubId = 101918;
const ronaldoId = 30893;
const cupId = 10074;
const competition = 'Saudi Super Cup';
const cupPath = '/leagues/10074/matches/super-cup';
const phases = { FT: 'FT', AET: 'AET', PEN: 'PEN', AP: 'PEN', HT: 'HT', PP: 'PST', CAN: 'CANC' };
const shotTags = { RightFoot: 'Derecha', LeftFoot: 'Izquierda', Header: 'Cabeza' };

const cardDetails = { Yellow: 'Yellow Card', Red: 'Red Card', YellowRed: 'Second Yellow Card' };

function fotmobIncident(event) {
  if (event.type === 'Card' && cardDetails[event.card]) {
    return { type: 'Card', detail: cardDetails[event.card], player: { name: event.player?.name } };
  }
  const names = event.type === 'Substitution' && event.swap?.map(({ name }) => name).filter(Boolean);
  return names?.length ? { type: 'Subst', player: { name: names.join(' / ') } } : null;
}

export function fotmobSource(path) {
  const result = /^\/matches\/[a-z0-9-]+\/[a-z0-9]+(?:#\d+)?$/.test(path ?? '') ? new URL(path, origin) : null;
  return result?.href;
}

export async function readFotmobPage(fetcher, url) {
  const response = await fetcher(new URL(url, origin), { cache: 'no-store', signal: AbortSignal.timeout(8_000) });
  if (!response.ok) throw new Error(`FotMob HTTP ${response.status}`);
  const source = await response.text();
  const pageData = /<script\b[^>]*\bid="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(source)?.[1];
  if (!pageData) throw new Error('FotMob no devolvió datos de la página.');
  return JSON.parse(pageData).props?.pageProps;
}

function halfTimeStamp(value) {
  const parts = /^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2}):(\d{2})$/.exec(value ?? '');
  if (!parts) return NaN;
  const [, day, month, year, hour, minute, second] = parts.map(Number);
  return Date.UTC(year, month - 1, day, hour, minute, second);
}

function hasInconsistentRestart(status) {
  const { firstHalfEnded, secondHalfStarted } = status.halfs ?? {};
  if (!firstHalfEnded || !secondHalfStarted) return false;
  const interval = halfTimeStamp(secondHalfStarted) - halfTimeStamp(firstHalfEnded);
  return Number.isFinite(interval) && interval < 8 * 60_000;
}

function phase(status) {
  if (status?.cancelled) return 'CANC';
  const known = phases[status?.reason?.short?.toUpperCase()];
  if (known || status?.finished) return known ?? null;
  if (!status?.started) return 'NS';
  const { halfs } = status;
  if (halfs?.secondExtraHalfStarted || halfs?.firstExtraHalfStarted) return 'ET';
  if (halfs?.secondHalfStarted) return '2H';
  if (halfs?.firstHalfEnded) return 'HT';
  return halfs?.firstHalfStarted ? '1H' : 'LIVE';
}

export async function fotmobCup(fetcher) {
  const data = await readFotmobPage(fetcher, cupPath);
  if (!Array.isArray(data?.fixtures?.allMatches)) throw new Error('FotMob no devolvió el calendario de la Supercopa.');
  return data.fixtures.allMatches.filter(({ home, away, status, id, pageUrl }) =>
    [home?.id, away?.id].some((team) => Number(team) === clubId) && /^\d+$/.test(id) &&
    fotmobSource(pageUrl) && phase(status) && Number.isFinite(Date.parse(status?.utcTime)),
  ).map(({ home, away, status, id, pageUrl }) => ({
    fotmobId: String(id), fotmobPath: pageUrl, home: home.name, away: away.name,
    kickoff: Date.parse(status.utcTime), competition, status: phase(status),
  }));
}

export async function fotmobFixture(fetcher, entry, teamId, playerId, now) {
  const source = fotmobSource(entry.fotmobPath);
  const matchUrl = source ? new URL(source) : null;
  if (matchUrl) {
    matchUrl.hash = '';
    if (now >= entry.kickoff - 5 * 60_000 && now <= entry.kickoff + 4 * 3_600_000) {
      matchUrl.searchParams.set('live', String(Math.floor(now / 20_000)));
    }
  }
  const { general, header, content } = matchUrl ? await readFotmobPage(fetcher, matchUrl) : {};
  const kickoff = Date.parse(general?.matchTimeUTCDate);
  const [home, away] = header?.teams ?? [];
  const reportedPhase = header?.status && phase(header.status);
  const matchEvents = content?.matchFacts?.events?.events;
  const inconsistentClock = reportedPhase === '2H' && hasInconsistentRestart(header.status);
  const corroboratedClock = inconsistentClock ? await verifiedSecondHalfClock(fetcher, entry, now) : null;
  const clockSuspect = inconsistentClock && !corroboratedClock;
  const secondHalfIncident = matchEvents?.some(({ type, time }) =>
    ['Goal', 'Card', 'Substitution'].includes(type) && Number.isInteger(time) && time > 45);
  const restartUnconfirmed = clockSuspect && !secondHalfIncident;
  const status = restartUnconfirmed ? 'HT' : reportedPhase;
  if (String(general?.matchId) !== entry.fotmobId || general?.leagueId !== cupId ||
      !Number.isFinite(kickoff) || Math.abs(kickoff - entry.kickoff) > 6 * 3_600_000 ||
      ![home?.id, away?.id].includes(clubId) || !status ||
      fixtureTeam(home?.name) !== fixtureTeam(entry.home) || fixtureTeam(away?.name) !== fixtureTeam(entry.away)) return null;

  const trackedSide = home.id === clubId ? 'home' : 'away';
  const translate = (team) => team.id === clubId ? teamId : -team.id;
  const events = (matchEvents ?? []).filter((event) => event.type === 'Goal' && !event.isPenaltyShootoutEvent)
    .map((event) => ({
      type: 'Goal',
      detail: event.ownGoal ? 'Own Goal' : event.goalDescriptionKey === 'penalty' ? 'Penalty' : 'Normal Goal',
      team: { id: translate(event.isHome ? home : away) },
      player: {
        id: event.player?.id === ronaldoId ? playerId : event.player?.id > 0 ? event.player.id : null,
        name: event.player?.id > 0 ? event.player.name : null,
      },
      time: { elapsed: event.time, extra: event.overloadTime },
      assist: { name: event.assistInput }, finish: shotTags[event.shotmapEvent?.shotType],
    })).sort((a, b) => a.time.elapsed - b.time.elapsed || (a.time.extra ?? 0) - (b.time.extra ?? 0));
  const goals = status === 'NS' ? { home: null, away: null } : { home: home.score, away: away.score };
  const complete = Array.isArray(matchEvents) && [home, away].every((team) =>
    Number.isInteger(team.score) && events.filter((event) => event.team.id === translate(team)).length === team.score);
  const incidents = (matchEvents ?? []).flatMap((event) => {
    const incident = fotmobIncident(event);
    return incident && Number.isInteger(event.time) ?
      [{ ...incident, time: { elapsed: event.time, extra: event.overloadTime } }] : [];
  });
  const timeline = [...events, ...incidents].sort((a, b) => a.time.elapsed - b.time.elapsed ||
    (a.time.extra ?? 0) - (b.time.extra ?? 0));
  const layout = content?.lineup;
  const lineup = layout?.lineupType === 'standard' && layout[`${trackedSide}Team`];
  const player = (row) => row.id === ronaldoId;
  const listed = [{ player: { id: playerId } }];
  const elapsed = corroboratedClock?.elapsed ?? (clockSuspect ? null : Number.parseInt(header.status.liveTime?.short, 10));
  const penalties = matchEvents?.findLast((event) => event.isPenaltyShootoutEvent)?.penShootoutScore;
  const venue = content?.matchFacts?.infoBox?.Stadium;
  return {
    fixture: { id: entry.id, date: new Date(kickoff).toISOString(), venue,
      status: { short: status, elapsed: Number.isInteger(elapsed) ? elapsed : null, extra: corroboratedClock?.extra,
        clockSource: corroboratedClock?.source, restartUnconfirmed, clockSuspect } },
    teams: { home: { id: translate(home), name: home.name }, away: { id: translate(away), name: away.name } },
    league: { name: competition }, goals,
    events: complete && events.every((event) => event.player.id || event.detail === 'Own Goal') ? timeline : undefined,
    reportedEvents: complete ? timeline : incidents,
    score: status === 'PEN' ? { extratime: goals, penalty: {
      home: penalties?.[0] ?? penalties?.home ?? null, away: penalties?.[1] ?? penalties?.away ?? null,
    } } : undefined,
    lineups: [{ team: { id: teamId }, startXI: lineup?.starters?.some(player) ? listed : [],
      substitutes: lineup?.subs?.some(player) ? listed : [] }],
  };
}
