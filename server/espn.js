import { normalize } from './archive.js';

const api = 'https://site.api.espn.com/apis/site/v2/sports/soccer/';
const clubs = new Map([
  ['ksa.1', 'Saudi Pro League'], ['ksa.kings.cup', "King's Cup"], ['ksa.super.cup', 'Saudi Super Cup'],
  ['afc.champions', 'AFC Champions League Elite'], ['afc.championselite', 'AFC Champions League Elite'],
  ['afc.champions.two', 'AFC Champions League Two'], ['afc.cup', 'AFC Champions League Two'],
  ['fifa.cwc', 'FIFA Club World Cup'], ['fifa.intercontinental', 'FIFA Intercontinental Cup'],
]);
const internationals = new Map([
  ['fifa.world', 'FIFA World Cup'], ['fifa.worldq.uefa', 'World Cup Qualification Europe'],
  ['uefa.euro', 'UEFA Euro'], ['uefa.euroq', 'Euro Championship Qualification'],
  ['uefa.nations', 'UEFA Nations League'], ['fifa.friendly', 'International friendly'],
]);
const leagueIds = new Map([
  ['21231', 'ksa.1'], ['22057', 'ksa.kings.cup'], ['3902', 'afc.champions'], ['2466', 'afc.cup'],
  ['2395', 'uefa.nations'], ['3922', 'fifa.friendly'],
]);
const phases = {
  STATUS_SCHEDULED: 'NS', STATUS_FIRST_HALF: '1H', STATUS_HALFTIME: 'HT', STATUS_SECOND_HALF: '2H',
  STATUS_IN_PROGRESS: 'LIVE', STATUS_EXTRA_TIME: 'ET', STATUS_FIRST_HALF_EXTRA_TIME: 'ET',
  STATUS_SECOND_HALF_EXTRA_TIME: 'ET', STATUS_HALFTIME_EXTRA_TIME: 'ET', STATUS_END_OF_REGULATION: 'ET',
  STATUS_FULL_TIME: 'FT', STATUS_FINAL: 'FT', STATUS_FULL_TIME_EXTRA_TIME: 'AET', STATUS_FINAL_OVERTIME: 'AET',
  STATUS_PENALTIES: 'P', STATUS_FINAL_PENALTIES: 'PEN', STATUS_FULL_TIME_PENALTIES: 'PEN',
  STATUS_POSTPONED: 'PST', STATUS_CANCELED: 'CANC', STATUS_CANCELLED: 'CANC', STATUS_SUSPENDED: 'SUSP',
  STATUS_ABANDONED: 'ABD', STATUS_DELAYED: 'INT',
};
const espnRonaldo = '22774';
const clubId = '817';
const portugalId = '482';
const teamID = (team) => String(team?.id ?? team?.team?.id ?? '');
const competitorName = (team) => team?.team?.displayName ?? team?.team?.name;
const competitionAliases = new Map([
  ['pro league', 'saudi pro league'], ['liga saudi', 'saudi pro league'], ['roshn saudi league', 'saudi pro league'],
  ['super cup', 'saudi super cup'], ['supercopa saudi', 'saudi super cup'], ['copa del rey saudi', 'king s cup'],
  ['kings cup', 'king s cup'], ['champions de asia', 'afc champions league'], ['afc champions league', 'afc champions league elite'],
  ['champions de asia elite', 'afc champions league elite'], ['champions de asia 2', 'afc champions league two'],
  ['uefa nations league', 'liga de naciones uefa'], ['world cup', 'fifa world cup'],
  ['euro championship', 'uefa euro'], ['friendlies', 'international friendly'],
  ['international friendlies', 'international friendly'], ['amistoso oficial de seleccion', 'international friendly'],
  ['world cup qualification europe', 'world cup qualification uefa'], ['world cup qualifiers uefa', 'world cup qualification uefa'],
]);
function competitionKey(name) {
  const key = normalize(name);
  const alias = competitionAliases.get(key) ?? key;
  return competitionAliases.get(alias) ?? alias;
}

const aliases = new Map([
  ['alfeiha', 'alfayha'], ['alfayhaa', 'alfayha'], ['alfaija', 'alfayha'], ['alfayha', 'alfayha'],
  ['alkholoud', 'alkholood'], ['netherlands', 'paisesbajos'], ['holland', 'paisesbajos'],
]);
export function fixtureTeam(name) {
  const key = normalize(name).replace(/\b(fc|sc|club)\b/g, '').replace(/\s/g, '');
  return aliases.get(key) ?? key;
}

export function sameProviderFixture(first, second) {
  return Math.abs(first.kickoff - second.kickoff) <= 6 * 3_600_000 &&
    competitionKey(first.competition) === competitionKey(second.competition) &&
    fixtureTeam(first.home) === fixtureTeam(second.home) && fixtureTeam(first.away) === fixtureTeam(second.away);
}

function clock(value) {
  const minute = /^(\d+)'?(?:\+(\d+)'?)?$/.exec(String(value ?? '').replaceAll('′', "'"));
  return { elapsed: minute ? Number(minute[1]) : null, extra: minute?.[2] ? Number(minute[2]) : null };
}

function sides(competition) {
  return ['home', 'away'].map((side) => competition?.competitors?.find((team) => team.homeAway === side));
}

export async function getEspn(fetcher, path) {
  const response = await fetcher(new URL(path, api), { cache: 'no-store', signal: AbortSignal.timeout(8_000) });
  if (!response.ok) throw new Error(`ESPN HTTP ${response.status}`);
  return response.json();
}

function venueInfo(venue) {
  return venue?.fullName ? {
    name: venue.fullName, city: venue.address?.city, country: venue.address?.country,
  } : undefined;
}

function espnEntry(event) {
  const competition = event.competitions?.[0];
  const [home, away] = sides(competition);
  const tracked = [teamID(home), teamID(away)].find((id) => id === clubId || id === portugalId);
  if (!tracked || !competitorName(home) || !competitorName(away) || !/^\d+$/.test(event.id)) return null;
  const slug = event.league?.slug ?? leagueIds.get(/~l:(\d+)~/.exec(event.uid ?? '')?.[1]);
  const allowed = tracked === portugalId ? internationals : clubs;
  const season = normalize(event.season?.slug || event.season?.displayName || event.seasonType?.name).replace(/^[\d ]+/, '');
  const name = allowed.get(slug) ?? (!slug && [...allowed.values()].find((title) => season === normalize(title)));
  if (!name) return null;
  const kickoff = Date.parse(competition.date);
  const status = phases[competition.status?.type?.name];
  if (!Number.isFinite(kickoff) || !status) return null;
  return { espnId: String(event.id), home: competitorName(home), away: competitorName(away),
    kickoff, competition: name, national: tracked === portugalId, status, venue: venueInfo(competition.venue ?? event.venue) };
}

export async function espnCalendar(fetcher, days, includeTeams = true) {
  const paths = days.map((day) => `all/scoreboard?dates=${day.replaceAll('-', '')}`);
  if (includeTeams) {
    for (const team of [clubId, portugalId]) {
      paths.push(`all/teams/${team}/schedule`, `all/teams/${team}/schedule?fixture=true`);
    }
  }
  const responses = await Promise.allSettled(paths.map(async (path) => {
    const data = await getEspn(fetcher, path);
    if (!Array.isArray(data.events)) throw new Error('ESPN no devolvió un calendario válido.');
    return data.events.map(espnEntry).filter(Boolean);
  }));
  const valid = responses.filter(({ status }) => status === 'fulfilled');
  if (!valid.length) throw responses[0].reason;
  return [...new Map(valid.flatMap(({ value }) => value).map((entry) => [entry.espnId, entry])).values()];
}

export function espnFixture(data, entry, teamId, playerId) {
  const competition = data.header?.competitions?.[0];
  const [home, away] = sides(competition);
  const status = phases[competition?.status?.type?.name];
  const tracked = entry.national ? portugalId : clubId;
  if (String(data.header?.id) !== entry.espnId || !status || !home || !away ||
      ![teamID(home), teamID(away)].includes(tracked) ||
      fixtureTeam(competitorName(home)) !== fixtureTeam(entry.home) ||
      fixtureTeam(competitorName(away)) !== fixtureTeam(entry.away) ||
      Math.abs(Date.parse(competition.date) - entry.kickoff) > 6 * 3_600_000) return null;

  const translated = (side) => teamID(side) === tracked ? teamId : -Number(teamID(side));
  const teams = new Map([[teamID(home), translated(home)], [teamID(away), translated(away)]]);
  const events = [];
  let validEvents = Array.isArray(data.keyEvents);
  for (const play of data.keyEvents ?? []) {
    if (!play.scoringPlay) {
      const detail = normalize(play.type?.text);
      const time = clock(play.clock?.displayValue);
      const names = play.participants?.map(({ athlete }) => athlete?.displayName).filter(Boolean);
      const card = ['yellow card', 'red card', 'second yellow card'].includes(detail);
      if (names?.length && Number.isInteger(time.elapsed) && (card || detail === 'substitution')) {
        events.push({ type: card ? 'Card' : 'Subst', detail, time, player: { name: names.join(' / ') } });
      }
      continue;
    }
    const kind = normalize(play.type?.text);
    if (kind.includes('shootout') || play.period?.number >= 5) continue;
    const athlete = play.participants?.[0]?.athlete;
    const side = teams.get(teamID(play.team));
    const time = clock(play.clock?.displayValue);
    if (!side || !athlete?.id || !Number.isInteger(time.elapsed)) {
      validEvents = false;
      continue;
    }
    const detail = kind.includes('own goal') ? 'Own Goal' : kind.includes('penalty') ? 'Penalty' : 'Normal Goal';
    events.push({ type: 'Goal', detail, time, team: { id: side },
      player: { id: String(athlete.id) === espnRonaldo ? playerId : -Number(athlete.id), name: athlete.displayName },
      assist: { name: play.participants?.[1]?.athlete?.displayName } });
  }
  events.sort((a, b) => a.time.elapsed - b.time.elapsed || (a.time.extra ?? 0) - (b.time.extra ?? 0));
  const numeric = (value) => value == null || value === '' || !Number.isInteger(Number(value)) ? null : Number(value);
  const scorefield = status === 'NS' ? () => null : (side) => numeric(side.score);
  const goals = { home: scorefield(home), away: scorefield(away) };
  if (['P', 'PEN'].includes(status) && (![home, away].every((side) => numeric(side.shootoutScore) !== null))) return null;
  const score = { extratime: goals, penalty: { home: numeric(home.shootoutScore), away: numeric(away.shootoutScore) } };
  const consistent = validEvents && [home, away].every((side) =>
    goals[side.homeAway] === events.filter((event) => event.type === 'Goal' && event.team.id === translated(side)).length);
  const squad = data.rosters?.find((roster) => teamID(roster.team) === tracked)?.roster ?? [];
  const player = (row) => ({ player: {
    id: String(row.athlete?.id) === espnRonaldo ? playerId : -Number(row.athlete?.id) || null,
  } });
  const active = squad.filter((row) => row.active !== false);
  return {
    fixture: { id: entry.fixtureId, date: competition.date, venue: venueInfo(data.gameInfo?.venue ?? competition.venue) ?? entry.venue,
      status: { short: status, ...clock(competition.status.displayClock) } },
    teams: { home: { id: translated(home), name: entry.home }, away: { id: translated(away), name: entry.away } },
    league: { name: entry.competition },
    goals, score, events: consistent ? events : undefined,
    lineups: [{ team: { id: teamId }, startXI: active.filter((row) => row.starter === true).map(player),
      substitutes: active.filter((row) => row.starter === false).map(player) }],
  };
}
