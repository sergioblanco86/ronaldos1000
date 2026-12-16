import { normalize } from './archive.js';

const phases = {
  STATUS_SCHEDULED: 'NS',
  STATUS_FIRST_HALF: '1H',
  STATUS_HALFTIME: 'HT',
  STATUS_SECOND_HALF: '2H',
  STATUS_FULL_TIME: 'FT',
  STATUS_FINAL: 'FT',
};
const espnRonaldo = '22774';

function clock(value) {
  const minute = /^(\d+)'?(?:\+(\d+)'?)?$/.exec(value ?? '');
  return { elapsed: minute ? Number(minute[1]) : null, extra: minute?.[2] ? Number(minute[2]) : null };
}

export function espnFixture(data, entry, teamId, playerId) {
  const competition = data.header?.competitions?.[0];
  const home = competition?.competitors?.find((team) => team.homeAway === 'home');
  const away = competition?.competitors?.find((team) => team.homeAway === 'away');
  const status = phases[competition?.status?.type?.name];
  if (String(data.header?.id) !== entry.espnId || !status || !home || !away ||
      normalize(home.team?.displayName) !== normalize(entry.home) ||
      normalize(away.team?.displayName) !== normalize(entry.away) ||
      Date.parse(competition.date) !== Date.parse(entry.kickoff)) return null;

  const homeId = -Number(home.id);
  const teams = new Map([[String(home.id), homeId], [String(away.id), teamId]]);
  const events = [];
  for (const play of data.keyEvents ?? []) {
    if (!play.scoringPlay) continue;
    const athlete = play.participants?.[0]?.athlete;
    const side = teams.get(String(play.team?.id));
    const time = clock(play.clock?.displayValue);
    if (!side || !athlete?.id || !Number.isInteger(time.elapsed)) return null;
    const kind = normalize(play.type?.text);
    const detail = kind.includes('own goal') ? 'Own Goal' : kind.includes('penalty') ? 'Penalty' : 'Normal Goal';
    events.push({ type: 'Goal', detail, time, team: { id: side },
      player: { id: String(athlete.id) === espnRonaldo ? playerId : -Number(athlete.id), name: athlete.displayName } });
  }
  const goals = { home: home.score == null ? null : Number(home.score), away: away.score == null ? null : Number(away.score) };
  if (status !== 'NS' && ([['home', homeId], ['away', teamId]].some(([side, id]) =>
    !Number.isInteger(goals[side]) || events.filter((event) => event.team.id === id).length !== goals[side]))) return null;
  const ronaldo = data.rosters?.find((roster) => String(roster.team?.id) === String(away.id))
    ?.roster?.find((entry) => String(entry.athlete?.id) === espnRonaldo);
  const listed = ronaldo ? [{ player: { id: playerId } }] : [];
  return {
    fixture: { id: entry.fixtureId, date: competition.date, venue: { name: data.gameInfo?.venue?.fullName },
      status: { short: status, ...clock(competition.status.displayClock) } },
    teams: { home: { id: homeId, name: entry.home }, away: { id: teamId, name: entry.away } },
    league: { name: 'Saudi Pro League' },
    goals, events, lineups: [{ team: { id: teamId }, startXI: ronaldo?.starter ? listed : [],
      substitutes: ronaldo && !ronaldo.starter ? listed : [] }],
  };
}
