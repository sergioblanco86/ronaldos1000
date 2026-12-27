import { archiveCut, baseline, label, normalize } from './archive.js';
import schedule from '../data/upcoming-fixtures.json' with { type: 'json' };
import { espnCalendar, espnFixture, getEspn, sameProviderFixture } from './espn.js';
import { fotmobCup, fotmobFixture, fotmobSource } from './fotmob.js';

export const liveStatuses = new Set(['1H', 'HT', '2H', 'ET', 'BT', 'P', 'LIVE', 'INT']);
export const finalStatuses = new Set(['FT', 'AET', 'PEN']);
const inactiveStatuses = new Set(['CANC', 'PST', 'SUSP', 'ABD', 'AWD', 'WO']);
const activeCompetitionNames = new Set([
  'pro league', 'saudi pro league', 'roshn saudi league', 'saudi league', 'king s cup', 'kings cup',
  'super cup', 'saudi super cup', 'afc champions league', 'afc champions league elite',
  'afc champions league two', 'afc cup', 'arab club champions cup', 'arab club championship',
  'fifa club world cup', 'fifa intercontinental cup',
]);
const nationalCompetitions = new Set([
  'world cup', 'fifa world cup', 'euro championship', 'uefa euro', 'uefa nations league', 'confederations cup',
  'friendlies', 'international friendlies', 'international friendly',
]);
const portugalTeam = 27;
const splitDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit',
});
export const riyadhDate = (timestamp) => splitDay.format(new Date(timestamp));
const DAY = 86_400_000;
const dayAfter = (date, days = 1) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
const API = 'https://v3.football.api-sports.io';
const PROVIDER = 'https://www.api-football.com/';
const SAUDI_TV = 'https://www.spl.com.sa/en/news/where-to-watch';
const ASIA_TV = 'https://www.the-afc.com/en/club/afc_champions_league/where_to_watch.html';
const trackedKickoffs = schedule.fixtures.map(({ kickoff, fixtureId }) => ({ kickoff: Date.parse(kickoff), fixtureId }));
const publishedEspn = schedule.fixtures.filter(({ espnId }) => espnId).map((entry) => ({
  ...entry, kickoff: Date.parse(entry.kickoff), national: false,
}));
const espnSource = (id) => id ? `https://www.espn.com/soccer/match/_/gameId/${id}` : undefined;
const fromBackup = (match) => Boolean(match.source) &&
  (match.source === espnSource(match.espnId) || match.source === fotmobSource(match.fotmobPath));
const nearKickoff = (kickoff, now) => kickoff >= now - 4 * 3_600_000 && kickoff <= now + 40 * 60_000;

function watchFor(competition) {
  const name = normalize(competition);
  if (name.startsWith('afc ') || name.startsWith('champions de asia')) return ASIA_TV;
  if (['pro league', 'saudi pro league', 'roshn saudi league', 'saudi league', 'liga saudi'].includes(name)) return SAUDI_TV;
  return null;
}

export function isOfficialFixture(fixture, teamId, national = false) {
  const competing = fixture.teams?.home?.id === teamId || fixture.teams?.away?.id === teamId;
  const competitionName = normalize(fixture.league?.name);
  if (national) {
    const region = normalize(fixture.league?.country);
    return competing && ['world', 'europe'].includes(region) && (nationalCompetitions.has(competitionName) ||
      /^(world cup (qualification|qualifiers?)|euro championship qualification|euro qualification|euro qualifiers?)\b/.test(competitionName));
  }
  const saudiCompetition = ['pro league', 'saudi pro league', 'roshn saudi league', 'saudi league', 'king s cup',
    'kings cup', 'super cup', 'saudi super cup'].includes(competitionName);
  return competing && activeCompetitionNames.has(competitionName) &&
    (!saudiCompetition || normalize(fixture.league?.country) === 'saudi arabia');
}

function eventMinute(time) {
  if (!Number.isInteger(time?.elapsed)) return null;
  return `${time.elapsed}${time.extra ? `+${time.extra}` : ''}′`;
}

function normalizedEvent(event) {
  const code = normalize(event.detail);
  return {
    teamId: event.team?.id ?? null,
    playerId: event.player?.id ?? null,
    player: event.player?.name ?? null,
    type: normalize(event.type),
    detail: code,
    minute: eventMinute(event.time),
    elapsed: event.time?.elapsed ?? null,
    assist: event.assist?.name ?? null,
    finish: event.finish ?? null,
  };
}

function isGoal(event) {
  return event.type === 'goal' && ['normal goal', 'penalty', 'own goal'].includes(event.detail);
}

const incidentTitles = {
  'yellow card': 'Tarjeta amarilla', 'red card': 'Tarjeta roja',
  'second yellow card': 'Segunda amarilla', substitution: 'Sustitución',
};
function incidentTitle(event) {
  if (event.type === 'card') return incidentTitles[event.detail];
  if (event.type === 'subst') return incidentTitles.substitution;
  return null;
}

function phaseEvents(status) {
  if (!liveStatuses.has(status) && !finalStatuses.has(status)) return [];
  const phases = [{ minute: '0′', title: 'Inicio del partido' }];
  if (status === 'HT') phases.unshift({ minute: '45′', title: 'Descanso' });
  if (['2H', 'ET', 'BT', 'P', 'FT', 'AET', 'PEN'].includes(status)) {
    phases.unshift({ minute: '46′', title: 'Inicio del segundo tiempo' });
  }
  return phases;
}

function reconcileEvents(input, playerId, teamId) {
  const events = [];
  const goals = [];
  let ronaldoReview = false;

  for (const row of input) {
    const event = normalizedEvent(row);
    if (isGoal(event)) {
      goals.push({ ...event, decision: 'score' });
      events.push(goals.at(-1));
    } else if (event.type === 'var' && /^(goal|possible goal)\b/.test(event.detail)) {
      const cancellation = /cancel|disallow|overturn/.test(event.detail);
      const confirmation = /confirm|award/.test(event.detail);
      const candidate = goals.findLast((goal) => goal.decision !== 'cancelled' &&
        event.teamId === goal.teamId && (!event.playerId || goal.playerId === event.playerId) &&
        Number.isInteger(event.elapsed) && Number.isInteger(goal.elapsed) &&
        event.elapsed >= goal.elapsed && event.elapsed - goal.elapsed <= 5);
      if (candidate) candidate.decision = cancellation ? 'cancelled' : confirmation ? 'score' : 'review';
      if (event.teamId === teamId && (event.playerId ?? candidate?.playerId) === playerId) {
        ronaldoReview = !cancellation && !confirmation;
      }
      events.push({ ...event, decision: cancellation ? 'cancelled' : confirmation ? 'confirmed' : 'review' });
    } else if (incidentTitle(event) && event.minute && event.player) {
      events.push(event);
    }
  }
  return { events, goals, ronaldoReview };
}

export function toMatch(fixture, teamId, playerId, now) {
  const { fixture: meta, teams, goals: score, league } = fixture;
  const side = teams.home.id === teamId ? 'home' : 'away';
  const otherSide = side === 'home' ? 'away' : 'home';
  const status = meta.status.short;
  const isShootout = status === 'P' || status === 'PEN';
  const homeGoals = isShootout ? fixture.score?.extratime?.home ?? score?.home : score?.home;
  const awayGoals = isShootout ? fixture.score?.extratime?.away ?? score?.away : score?.away;
  const teamGoals = side === 'home' ? homeGoals : awayGoals;
  const kickoff = Date.parse(meta.date);
  const hasEvents = Array.isArray(fixture.events);
  const { events, goals, ronaldoReview } = reconcileEvents(hasEvents ? fixture.events : fixture.reportedEvents ?? [], playerId, teamId);

  let counted = goals.filter((goal) => goal.teamId === teamId && goal.decision === 'score');
  if (isShootout && Number.isInteger(teamGoals) && counted.length > teamGoals &&
      counted.slice(teamGoals).every((goal) => goal.detail === 'penalty' && goal.elapsed >= 120)) {
    for (const penalty of counted.slice(teamGoals)) penalty.decision = 'shootout';
    counted = counted.slice(0, teamGoals);
  }

  const reviewCount = goals.filter((goal) => goal.teamId === teamId && goal.decision === 'review').length;
  const identified = hasEvents && Number.isInteger(teamGoals) &&
    counted.every((goal) => goal.playerId !== null || goal.detail === 'own goal');
  const complete = identified && counted.length === teamGoals && !reviewCount;
  const usableLive = liveStatuses.has(status) && identified && counted.length <= teamGoals &&
    teamGoals - counted.length <= reviewCount;

  const confirmed = complete || usableLive ? counted.filter((goal) => goal.playerId === playerId && goal.detail !== 'own goal') : [];
  const competition = label(league.name);
  const day = riyadhDate(kickoff);
  const watched = watchFor(league.name);
  const finalScore = side === 'home' ? [homeGoals, awayGoals] : [awayGoals, homeGoals];
  const lineup = fixture.lineups?.find(({ team }) => team?.id === teamId);
  const listed = (entry) => entry.player?.id === playerId;
  const starters = lineup?.startXI ?? [];
  const substitutes = lineup?.substitutes ?? [];
  const squadIds = [...starters, ...substitutes].map(({ player }) => player?.id);
  const completeSquad = starters.length === 11 && substitutes.length > 0 &&
    squadIds.every((id) => Number.isInteger(id) && id !== 0) && new Set(squadIds).size === squadIds.length;
  const ronaldoRole = starters.some(listed) ? 'starter' : substitutes.some(listed) ? 'bench' : completeSquad ? 'out' : null;
  const ronaldoListed = ronaldoRole === 'starter' || ronaldoRole === 'bench';

  const timeline = [...events.filter((event) => event.decision !== 'shootout').reverse().map((event) => ({
    minute: event.minute, player: event.player,
    ronaldo: isGoal(event) && event.playerId === playerId && event.teamId === teamId && event.detail !== 'own goal',
    title: incidentTitle(event) || (event.type === 'var' ? {
      cancelled: 'Gol anulado por el VAR', confirmed: 'Gol confirmado por el VAR', review: 'Revisión del VAR',
    }[event.decision] : event.decision === 'cancelled' ? 'Gol anulado' :
      event.decision === 'review' ? 'Gol en revisión' : event.detail === 'own goal' ? 'Autogol' :
        event.playerId === null ? 'Gol con autor por confirmar' : event.detail === 'penalty' ? 'Gol de penal' : 'Gol'),
    pending: event.decision === 'review' || (isGoal(event) && event.playerId === null && event.detail !== 'own goal'),
  })), ...phaseEvents(status)].sort((a, b) => minuteValue(b.minute) - minuteValue(a.minute));
  if (finalStatuses.has(status)) timeline.unshift({ minute: null, title: 'Final del partido' });

  return {
    id: meta.id, date: day, kickoff, competition, status,
    venue: meta.venue?.name ? { name: meta.venue.name, city: meta.venue.city, country: meta.venue.country } : null,
    home: label(teams.home.name), away: label(teams.away.name),
    homeGoals: homeGoals ?? null, awayGoals: awayGoals ?? null,
    homePenalties: isShootout ? fixture.score?.penalty?.home ?? null : null,
    awayPenalties: isShootout ? fixture.score?.penalty?.away ?? null : null,
    minute: status === 'HT' ? null : eventMinute({ elapsed: meta.status.elapsed, extra: meta.status.extra }),
    restartUnconfirmed: meta.status.restartUnconfirmed || undefined,
    clockSuspect: meta.status.clockSuspect || undefined,
    clockSource: meta.status.clockSource,
    source: PROVIDER, watch: watched, hasEvents, complete, usableLive, updatedAt: now, ronaldoListed, ronaldoRole,
    ronaldoReview: ronaldoReview || (!complete && counted.some((event) => event.playerId === playerId)),
    goals: confirmed.map((goal) => ({
      date: day, team: label(teams[side].name), opponent: label(teams[otherSide].name),
      competition, venue: meta.venue?.name ?? null,
      result: finalScore.every(Number.isInteger) ? finalScore.join('–') : null,
      minute: goal.minute, tags: [...(goal.detail === 'penalty' ? ['Penal'] : []), ...(goal.finish ? [goal.finish] : [])],
      description: goal.assist ? `Gol de Cristiano Ronaldo con asistencia de ${goal.assist}.` : null,
      source: PROVIDER, fixtureId: meta.id, provisional: !finalStatuses.has(status),
    })),
    events: timeline,
  };
}

function boundedEnv(env, name, fallback, minimum) {
  const value = Number(env[name]);
  return Number.isInteger(value) && value >= minimum ? value : fallback;
}

export class ApiFootball {
  constructor(key, { fetcher = (...args) => fetch(...args), env = globalThis.process?.env ?? {}, minRequestInterval = 0 } = {}) {
    this.key = key;
    this.fetcher = fetcher;
    this.minRequestInterval = minRequestInterval;
    this.lastRequestAt = 0;
    this.teamId = boundedEnv(env, 'API_FOOTBALL_TEAM_ID', null, 1);
    this.playerId = boundedEnv(env, 'API_FOOTBALL_PLAYER_ID', 874, 1);
    this.primaryDelay = boundedEnv(env, 'API_FOOTBALL_LIVE_SECONDS', 180, 60) * 1_000;
    this.overrideSeason = boundedEnv(env, 'API_FOOTBALL_SEASON', null, 2002);
  }

  async get(path, parameters) {
    const url = new URL(path, API);
    for (const [key, value] of Object.entries(parameters)) url.searchParams.set(key, value);
    const cooldown = this.minRequestInterval - (Date.now() - this.lastRequestAt);
    if (cooldown > 0) await new Promise((resolve) => setTimeout(resolve, cooldown));
    this.lastRequestAt = Date.now();
    const response = await this.fetcher(url, {
      cache: 'no-store',
      headers: { 'x-apisports-key': this.key },
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) throw new Error(`API-Football HTTP ${response.status}`);
    const data = await response.json();
    if (Object.keys(data.errors ?? {}).length || !Array.isArray(data.response)) {
      const reason = Object.keys(data.errors ?? {}).join(', ') || 'formato inesperado';
      const rateLimit = typeof data.errors?.rateLimit === 'string' ? data.errors.rateLimit.replaceAll(this.key, '[hidden]').slice(0, 240) : '';
      throw new Error(`API-Football ${url.pathname}${url.search}: ${reason}${rateLimit ? ' · ' + rateLimit : ''}`);
    }
    if (data.paging?.total > 1) throw new Error('API-Football devolvió un calendario paginado inesperado.');
    return data.response;
  }

  async resolveTeam() {
    if (this.teamId) return this.teamId;
    const teams = await this.get('/teams', { search: 'Nassr' });
    const candidates = teams.filter(({ team }) => /^al nassr( fc)?$/.test(normalize(team.name)) &&
      normalize(team.country) === 'saudi arabia' && !team.national);
    if (candidates.length !== 1) throw new Error('No se pudo identificar un único Al Nassr en API-Football.');
    this.teamId = candidates[0].team.id;
    return this.teamId;
  }

  eligibleTeam(fixture) {
    if (isOfficialFixture(fixture, this.teamId)) return this.teamId;
    if (isOfficialFixture(fixture, portugalTeam, true)) return portugalTeam;
    return null;
  }

  async fixtures(now, calendarDay) {
    const team = await this.resolveTeam();
    if (!this.overrideSeason) {
      const today = riyadhDate(now);
      const lastDay = dayAfter(today);
      const fixtures = [];
      const firstDay = dayAfter(calendarDay ?? dayAfter(baseline.date, -1));
      const dates = [today];
      for (let date = firstDay; date < today && dates.length < 4; date = dayAfter(date)) dates.push(date);
      dates.push(lastDay);
      let error;
      let available = false;
      let todayRead = false;
      for (const date of dates) {
        try {
          const rows = await this.get('/fixtures', { date, timezone: 'Asia/Riyadh' });
          fixtures.push(...rows.filter((fixture) => this.eligibleTeam(fixture)));
          available = true;
          if (date === today) todayRead = true;
          if (date < today && date === dayAfter(calendarDay ?? dayAfter(baseline.date, -1))) calendarDay = date;
        } catch (failure) {
          error ??= failure;
        }
      }
      return { fixtures, calendarDay, available, todayRead, error };
    }

    const end = riyadhDate(now + 21 * DAY);
    const results = new Map();
    for (const id of new Set([team, portugalTeam])) {
      const fixtures = await this.get('/fixtures', {
        team: id, season: this.overrideSeason, from: archiveCut.date, to: end, timezone: 'Asia/Riyadh',
      });
      for (const fixture of fixtures) {
        if (this.eligibleTeam(fixture) && riyadhDate(Date.parse(fixture.fixture.date)) >= baseline.date) {
          results.set(fixture.fixture.id, fixture);
        }
      }
    }
    return { fixtures: [...results.values()], calendarDay };
  }

  async alternateCalendar(now) {
    const today = riyadhDate(now);
    const days = new Set([dayAfter(today, -1), today, dayAfter(today)]);
    for (const { kickoff } of trackedKickoffs) {
      if (kickoff > now && kickoff <= now + 21 * DAY) days.add(riyadhDate(kickoff));
    }
    const calendars = [espnCalendar(this.fetcher, [...days])];
    const cupWindow = schedule.fixtures.some(({ competition, kickoff }) =>
      competition === 'Supercopa saudí' && Math.abs(Date.parse(kickoff) - now) <= 8 * DAY);
    if (cupWindow) calendars.push(fotmobCup(this.fetcher));
    const results = await Promise.allSettled(calendars);
    const available = results.filter(({ status }) => status === 'fulfilled');
    if (!available.length) throw results[0].reason;
    return available.flatMap(({ value }) => value);
  }

  async details(ids, now, known = new Map()) {
    const matches = [];
    let error;
    for (const id of ids) {
      const previous = known.get(id);
      const apiId = previous?.apiId ?? (id > 0 ? id : null);
      let lastPrimaryAt = previous?.lastPrimaryAt ?? 0;
      const readPrimary = async () => {
        lastPrimaryAt = now;
        try {
          await this.resolveTeam();
          const fixtures = await this.get('/fixtures', { id: apiId });
          const fixture = fixtures.find((row) => row.fixture?.id === apiId);
          const team = fixture && this.eligibleTeam(fixture);
          return team ? toMatch(fixture, team, this.playerId, now) : null;
        } catch (failure) {
          error ??= failure;
          return null;
        }
      };
      let primary;
      const hasBackup = previous?.espnId || previous?.fotmobPath;
      const primaryInterval = previous?.restartUnconfirmed || previous?.clockSuspect ? 30_000 : this.primaryDelay;
      if (apiId && (!hasBackup || now - lastPrimaryAt >= primaryInterval || !liveStatuses.has(previous.status))) {
        primary = await readPrimary();
      }

      let entry = previous?.espnId ? { ...previous, national: previous.espnNational } :
        publishedEspn.find((row) => row.fixtureId === id);
      const reference = previous?.updatedAt ? previous : null;
      const needBackup = !primary || (primary.status === 'NS' && primary.kickoff <= now) ||
        (liveStatuses.has(primary.status) && (entry || previous?.fotmobPath || !primary.complete || sameProgress(primary, previous))) ||
        (finalStatuses.has(primary.status) && !primary.complete) ||
        progress(primary) < progress(previous) ||
        (primary.status === 'NS' && !primary.ronaldoListed && nearKickoff(primary.kickoff, now));

      let alternate;
      if (needBackup) {
        try {
          if (!entry && !previous?.fotmobPath && (primary ?? previous)) {
            const fixture = primary ?? previous;
            const day = riyadhDate(fixture.kickoff);
            const entries = await espnCalendar(this.fetcher, [day, dayAfter(day, -1)], false);
            const candidates = entries.filter((candidate) => sameProviderFixture(candidate, fixture));
            if (candidates.length === 1) entry = candidates[0];
          }
          if (entry) {
            const data = await getEspn(this.fetcher, `all/summary?event=${entry.espnId}`);
            const team = entry.national ? portugalTeam : this.teamId ?? 2939;
            const raw = espnFixture(data, { ...entry, fixtureId: id }, team, this.playerId);
            if (!raw) throw new Error('ESPN no pudo verificar los datos del partido.');
            alternate = toMatch(raw, team, this.playerId, now);
            alternate.source = espnSource(entry.espnId);
            alternate.goals = alternate.goals.map((goal) => ({ ...goal, source: alternate.source }));
          }
        } catch (failure) {
          error ??= failure;
        }
      }
      if (needBackup && previous?.fotmobPath && (!alternate ||
          (!alternate.complete && alternate.kickoff <= now) || !alternate.ronaldoListed && alternate.status === 'NS')) {
        try {
          const team = this.teamId ?? 2939;
          const raw = await fotmobFixture(this.fetcher, previous, team, this.playerId, now);
          if (raw) {
            const cup = toMatch(raw, team, this.playerId, now);
            cup.source = fotmobSource(previous.fotmobPath);
            cup.goals = cup.goals.map((goal) => ({ ...goal, source: cup.source }));
            if (preferAlternate(cup, alternate) || !alternate.ronaldoListed && cup.ronaldoListed &&
                sameProgress(alternate, cup)) alternate = cup;
          }
        } catch (failure) {
          error ??= failure;
        }
      }
      if (!primary && apiId && alternate?.clockSuspect && now - lastPrimaryAt >= 30_000) {
        primary = await readPrimary();
      }
      if (!primary && alternate?.restartUnconfirmed && reference?.status === '2H' &&
          (reference.source === PROVIDER || reference.restartConfirmed)) {
        alternate = {
          ...alternate, status: '2H', restartUnconfirmed: undefined, restartConfirmed: true,
          goals: alternate.goals.map((goal) => ({ ...goal, provisional: true })),
          events: [...phaseEvents('2H').slice(0, 1), ...alternate.events.filter((event) => event.title !== 'Descanso')],
        };
      }
      let match = primary;
      if (alternate && preferAlternate(alternate, primary)) match = alternate;
      const correctedHalftime = reference?.status === '2H' && reference.fotmobPath &&
        reference.source === fotmobSource(reference.fotmobPath) && match?.status === 'HT' &&
        alternate?.restartUnconfirmed;
      if (reference && match && !correctedHalftime && !inactiveStatuses.has(match.status) &&
          progress(match) < progress(reference)) match = null;
      if (!match) continue;
      if ((reference?.complete || reference?.usableLive) && !match.complete && !match.hasEvents &&
          (liveStatuses.has(match.status) || finalStatuses.has(match.status)) &&
          Number.isInteger(match.homeGoals) && Number.isInteger(match.awayGoals) &&
          match.homeGoals >= reference.homeGoals && match.awayGoals >= reference.awayGoals) {
        const unchangedScore = reference.complete && sameScore(match, reference);
        match = {
          ...match, complete: unchangedScore, usableLive: true,
          events: match.events.some((event) => event.player || event.pending) ? match.events : reference.events,
          goals: reference.goals.map((goal) => ({
            ...goal, result: match.home === goal.team ? [match.homeGoals, match.awayGoals].join('–') :
              [match.awayGoals, match.homeGoals].join('–'), provisional: !unchangedScore || !finalStatuses.has(match.status),
          })),
        };
      }
      const lineup = [primary, alternate].find((candidate) => candidate?.ronaldoListed) ??
        [match, primary, alternate, previous].find((candidate) => candidate?.ronaldoRole || candidate?.ronaldoListed);
      if (lineup) {
        match = { ...match, ronaldoListed: lineup.ronaldoListed, ronaldoRole: lineup.ronaldoRole };
      }
      const clockSuspect = alternate ? alternate.clockSuspect : previous?.clockSuspect;
      matches.push(linkMatch({ ...match, clockSuspect, lastPrimaryAt }, id, apiId, { ...previous, ...entry }));
    }
    if (!matches.length && error) throw error;
    return matches;
  }
}

const phaseOrder = new Map(['TBD', 'NS', '1H', 'HT', '2H', 'ET', 'BT', 'P', 'FT', 'AET', 'PEN']
  .map((status, index) => [status, index]));
const progress = (match) => phaseOrder.get(match?.status) ??
  (match?.status === 'LIVE' ? (Number.parseInt(match.minute, 10) > 45 ? 4 : 2) : -1);
const minuteValue = (minute) => {
  const [base, extra] = String(minute ?? '').split('+');
  return (Number.parseInt(base, 10) || 0) * 100 + (Number.parseInt(extra, 10) || 0);
};
const sameScore = (first, second) => first.homeGoals === second.homeGoals && first.awayGoals === second.awayGoals;
const sameProgress = (first, second) => Boolean(first && second && first.status === second.status &&
  minuteValue(first.minute) === minuteValue(second.minute) && sameScore(first, second));
function preferAlternate(alternate, primary) {
  if (!primary) return true;
  if (alternate.clockSuspect && primary.status === alternate.status && primary.complete && !primary.clockSuspect) return false;
  if (inactiveStatuses.has(primary.status) || primary.ronaldoReview && alternate.complete &&
      progress(alternate) === progress(primary) && sameScore(alternate, primary)) return false;
  const phaseChange = progress(alternate) - progress(primary);
  if (phaseChange) return phaseChange > 0;
  if (finalStatuses.has(primary.status)) return alternate.complete && !primary.complete;
  if (minuteValue(alternate.minute) < minuteValue(primary.minute)) {
    return alternate.complete && !primary.complete && sameScore(alternate, primary);
  }
  if (!sameScore(alternate, primary)) {
    return minuteValue(alternate.minute) > minuteValue(primary.minute) ||
      (alternate.complete && !primary.complete);
  }
  return alternate.complete && !primary.complete ||
    alternate.complete === primary.complete && minuteValue(alternate.minute) > minuteValue(primary.minute);
}

function linkMatch(match, id, apiId, entry) {
  return { ...match, venue: match.venue ?? entry?.venue, id, apiId, espnId: entry?.espnId ?? match.espnId,
    espnNational: entry?.national ?? entry?.espnNational ?? match.espnNational,
    fotmobId: entry?.fotmobId ?? match.fotmobId, fotmobPath: entry?.fotmobPath ?? match.fotmobPath,
    goals: match.goals.map((goal) => ({ ...goal, fixtureId: id })) };
}

function shouldFetch(match, now, liveDelay) {
  if (liveStatuses.has(match.status)) return now - match.updatedAt >= liveDelay;
  if (finalStatuses.has(match.status)) {
    const age = now - match.kickoff;
    if (!match.complete) return now - match.updatedAt >= (age <= DAY ? 5 * 60_000 : DAY);
    const interval = age <= 3 * 3_600_000 ? 30 * 60_000 : age <= DAY ? 3 * 3_600_000 : 6 * 3_600_000;
    return age <= 7 * DAY && now - match.updatedAt >= interval;
  }
  if (!['NS', 'TBD'].includes(match.status) || match.kickoff < now - 4 * 3_600_000) return false;
  const untilKickoff = match.kickoff - now;
  if (untilKickoff <= 5 * 60_000) return now - match.updatedAt >= liveDelay;
  return match.status === 'NS' && untilKickoff <= 40 * 60_000 && now - match.updatedAt >= 15 * 60_000;
}

export class MatchFeed {
  constructor(store, provider, env = globalThis.process?.env ?? {}) {
    this.store = store;
    this.provider = provider;
    this.snapshot = store.get();
    this.liveDelay = boundedEnv(env, 'API_FOOTBALL_LIVE_SECONDS', 180, 60) * 1_000;
    this.backupDelay = boundedEnv(env, 'BACKUP_LIVE_SECONDS', 20, 20) * 1_000;
    this.scheduleDelay = boundedEnv(env, 'API_FOOTBALL_FIXTURES_REFRESH_MINUTES', 180, 5) * 60_000;
    this.failure = null;
    this.failures = 0;
    this.timer = null;
    this.running = false;
    this.lastSchedule = this.snapshot.lastSchedule ?? 0;
    this.lastBackupCalendar = this.snapshot.lastBackupCalendar ?? 0;
    this.lastScheduleAttempt = this.snapshot.lastScheduleAttempt ?? 0;
  }

  start() {
    if (this.running || !this.provider) return;
    this.running = true;
    void this.tick();
  }

  stop() {
    this.running = false;
    clearTimeout(this.timer);
  }

  async tick() {
    const now = Date.now();
    await this.refresh(now);
    if (!this.running) return;
    this.timer = setTimeout(() => void this.tick(), this.nextDelay(now));
  }

  async refresh(now = Date.now()) {
    try {
      await this.sync(now);
      this.failure = null;
      this.failures = 0;
    } catch (error) {
      this.failure = 'El proveedor no respondió correctamente.';
      this.failures += 1;
      console.warn(error.message);
    }
  }

  nextDelay(now = Date.now()) {
    const recent = trackedKickoffs.some(({ kickoff }) => nearKickoff(kickoff, now)) ||
      this.snapshot.matches.some((match) => liveStatuses.has(match.status) ||
      (['NS', 'TBD'].includes(match.status) && match.kickoff - now <= 40 * 60_000 &&
        match.kickoff - now >= -4 * 3_600_000) ||
      (finalStatuses.has(match.status) && !match.complete && now - match.kickoff < DAY));
    const liveBackup = this.snapshot.matches.some((match) =>
      liveStatuses.has(match.status) && (match.espnId || match.fotmobPath));
    const delay = liveBackup ? this.backupDelay : recent ? this.liveDelay : Math.min(5 * 60_000, this.scheduleDelay);
    const backoff = this.failures ? Math.min(30 * 60_000, 60_000 * 2 ** Math.min(this.failures, 5)) : 0;
    return Math.max(delay, liveBackup ? Math.min(backoff, 60_000) : recent ? Math.min(backoff, 5 * 60_000) : backoff);
  }

  async sync(now) {
    const matches = new Map(this.snapshot.matches.map((match) => [match.id, match]));
    const intervalFor = (match) => match.espnId || match.fotmobPath ? this.backupDelay : this.liveDelay;
    const urgentIds = trackedKickoffs.filter(({ fixtureId, kickoff }) => {
      if (!fixtureId || !nearKickoff(kickoff, now)) return false;
      const match = matches.get(fixtureId);
      return !match || (liveStatuses.has(match.status) || match.status === 'NS') && shouldFetch(match, now, intervalFor(match));
    }).map(({ fixtureId }) => fixtureId);
    let error;
    let updated = false;
    let usedBackup = false;
    let lastBackupCalendar = this.lastBackupCalendar;
    const checkBackup = this.provider.alternateCalendar &&
      (!lastBackupCalendar || now - lastBackupCalendar >= Math.min(this.scheduleDelay, 30 * 60_000) ||
        riyadhDate(now) !== riyadhDate(lastBackupCalendar) ||
        trackedKickoffs.some(({ kickoff }) => nearKickoff(kickoff, now)) && now - lastBackupCalendar >= 5 * 60_000);
    const secondary = checkBackup ? this.provider.alternateCalendar(now).catch(() => null) : null;
    if (urgentIds.length) {
      try {
        const details = await this.provider.details(urgentIds, now, matches);
        for (const match of details) matches.set(match.id, match);
        updated = details.length > 0;
        usedBackup = updated && details.every(fromBackup);
      } catch (failure) {
        error = failure;
      }
    }
    const waitingForMatch = trackedKickoffs.some(({ fixtureId, kickoff }) => nearKickoff(kickoff, now) &&
      !(fixtureId ? matches.has(fixtureId) : [...matches.values()].some((match) => Math.abs(match.kickoff - kickoff) < 30 * 60_000)));
    const refreshCalendar = now - this.lastScheduleAttempt >= 5 * 60_000 &&
      (!this.lastSchedule || now - this.lastSchedule >= this.scheduleDelay ||
       riyadhDate(now) !== riyadhDate(this.lastSchedule) || waitingForMatch);
    let calendarDay = this.snapshot.calendarDay;
    let lastSchedule = this.lastSchedule;
    if (refreshCalendar) {
      this.lastScheduleAttempt = now;
      const calendar = await this.provider.fixtures(now, calendarDay).catch((failure) => ({
        fixtures: [], calendarDay, available: false, todayRead: false, error: failure,
      }));
      calendarDay = calendar.calendarDay;
      updated ||= calendar.available !== false;
      if (calendar.todayRead !== false) lastSchedule = now;
      error ??= calendar.error;
      const { fixtures } = calendar;
      for (const fixture of fixtures) {
        const id = fixture.fixture.id;
        const candidate = toMatch(fixture, this.provider.eligibleTeam(fixture), this.provider.playerId, 0);
        const equivalent = [...matches.values()].filter((row) => row.id < 0 && sameProviderFixture(row, candidate));
        const duplicate = equivalent.length === 1 ? equivalent[0] : null;
        const direct = matches.get(id);
        const previous = direct && duplicate ?
          (direct.complete || !duplicate.complete ? direct : duplicate) : direct ?? duplicate;
        if (direct && duplicate) matches.delete(previous === direct ? duplicate.id : direct.id);
        const entry = previous?.espnId ? previous : publishedEspn.find((row) => row.fixtureId === id);
        const preserve = previous && (previous.updatedAt === now ||
          (progress(previous) >= progress(candidate) && !inactiveStatuses.has(candidate.status) &&
           (previous.hasEvents || previous.updatedAt && previous.status === candidate.status &&
            previous.kickoff === candidate.kickoff)));
        const stableId = previous?.id ?? id;
        matches.set(stableId, linkMatch(preserve ? previous : candidate, stableId, id, entry));
      }
    }
    const entries = await secondary;
    if (entries) {
      updated = true;
      lastBackupCalendar = now;
      for (const entry of entries) {
        if (riyadhDate(entry.kickoff) < baseline.date || entry.kickoff > now + 60 * DAY) continue;
        const linked = [...matches.values()].find((row) => entry.espnId ?
          row.espnId === entry.espnId : row.fotmobId === entry.fotmobId);
        const candidates = linked ? [linked] : [...matches.values()].filter((row) => sameProviderFixture(row, entry));
        if (candidates.length > 1) continue;
        const previous = candidates[0];
        const curated = publishedEspn.find((row) => row.espnId === entry.espnId);
        const id = previous?.id ?? curated?.fixtureId ??
          (entry.espnId ? -Number(entry.espnId) : -1_000_000_000_000 - Number(entry.fotmobId));
        if (previous) {
          matches.set(id, linkMatch(previous, id, previous.apiId ?? (id > 0 ? id : null), entry));
        } else if (entry.status === 'NS' || liveStatuses.has(entry.status) || finalStatuses.has(entry.status)) {
          matches.set(id, linkMatch({
            id, kickoff: entry.kickoff, date: riyadhDate(entry.kickoff), home: entry.home, away: entry.away,
            status: entry.status, competition: label(entry.competition), goals: [], events: [], complete: false,
            updatedAt: 0, source: espnSource(entry.espnId) ?? fotmobSource(entry.fotmobPath),
          }, id, curated?.fixtureId ?? null, entry));
        }
      }
    }
    const due = [...matches.values()].filter((match) =>
      !urgentIds.includes(match.id) && shouldFetch(match, now, intervalFor(match)),
    );
    const isCurrent = (match) => liveStatuses.has(match.status) || nearKickoff(match.kickoff, now);
    const ids = due.sort((a, b) => Number(isCurrent(b)) - Number(isCurrent(a)) ||
      a.updatedAt - b.updatedAt || a.kickoff - b.kickoff)
      .slice(0, refreshCalendar ? 3 : 5).map(({ id }) => id);
    let detailsUpdated = false;
    if (ids.length) {
      try {
        const details = await this.provider.details(ids, now, matches);
        for (const match of details) matches.set(match.id, match);
        detailsUpdated = details.length > 0;
        updated ||= detailsUpdated;
        usedBackup ||= details.length === ids.length && details.some(fromBackup);
        if (details.length !== ids.length) throw new Error('Los proveedores omitieron partidos solicitados.');
      } catch (failure) {
        error ??= failure;
      }
    }
    if (updated) {
      const snapshot = { matches: [...matches.values()], lastSync: now, calendarDay, lastSchedule, lastBackupCalendar,
        lastScheduleAttempt: this.lastScheduleAttempt };
      await this.store.save(snapshot);
      this.snapshot = snapshot;
      this.lastSchedule = lastSchedule;
      this.lastBackupCalendar = lastBackupCalendar;
    }
    if (error && !usedBackup && !(entries && (detailsUpdated || !ids.length))) throw error;
  }

  state(now = Date.now()) {
    const live = this.snapshot.matches.find(({ status }) => liveStatuses.has(status));
    const liveInterval = live?.espnId || live?.fotmobPath ? this.backupDelay : this.liveDelay;
    const stale = Boolean(live && now - live.updatedAt > 3 * liveInterval);
    const health = !this.provider ? 'archive' : stale || (this.failure && !live) ? 'degraded' :
      this.snapshot.lastSync ? 'connected' : 'connecting';
    return { ...this.snapshot, health, stale, delay: this.liveDelay };
  }
}

export function summarizeMatches(matches, now) {
  const ordered = [...matches].sort((a, b) => a.kickoff - b.kickoff || a.id - b.id);
  const addedGoals = [];
  let unresolved = false;
  let liveMatch = null;
  let nextMatch = null;
  let lastMatch = null;
  for (const match of ordered) {
    if (finalStatuses.has(match.status)) {
      lastMatch = match;
      if (!unresolved && (match.complete || match.usableLive)) addedGoals.push(...match.goals);
      unresolved ||= !match.complete;
    } else if (liveStatuses.has(match.status)) {
      if (!liveMatch || match.kickoff < now || liveMatch.kickoff >= now) liveMatch = match;
      if (!unresolved && (match.complete || match.usableLive)) addedGoals.push(...match.goals);
      unresolved = true;
    } else if (!nextMatch && !inactiveStatuses.has(match.status) && match.kickoff >= now) {
      nextMatch = match;
    }
  }
  return { addedGoals, liveMatch, nextMatch, lastMatch };
}
