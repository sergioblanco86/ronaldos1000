import { archiveCut, baseline, label, normalize } from './archive.js';
import schedule from '../data/upcoming-fixtures.json' with { type: 'json' };
import { espnFixture } from './espn.js';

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
const nearKickoff = (kickoff, now) => kickoff >= now - 4 * 3_600_000 && kickoff <= now + 40 * 60_000;

function watchFor(competition) {
  const name = normalize(competition);
  if (name.startsWith('afc ')) return ASIA_TV;
  if (['pro league', 'saudi pro league', 'roshn saudi league', 'saudi league'].includes(name)) return SAUDI_TV;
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
  };
}

function isGoal(event) {
  return event.type === 'goal' && ['normal goal', 'penalty', 'own goal'].includes(event.detail);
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
  const { events, goals, ronaldoReview } = reconcileEvents(hasEvents ? fixture.events : [], playerId, teamId);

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
  const ronaldoRole = lineup?.startXI?.some(listed) ? 'starter' :
    lineup?.substitutes?.some(listed) ? 'bench' : null;
  const ronaldoListed = Boolean(ronaldoRole);

  return {
    id: meta.id, date: day, kickoff, competition, status,
    home: label(teams.home.name), away: label(teams.away.name),
    homeGoals: homeGoals ?? null, awayGoals: awayGoals ?? null,
    homePenalties: isShootout ? fixture.score?.penalty?.home ?? null : null,
    awayPenalties: isShootout ? fixture.score?.penalty?.away ?? null : null,
    minute: eventMinute({ elapsed: meta.status.elapsed, extra: meta.status.extra }),
    source: PROVIDER, watch: watched, hasEvents, complete, usableLive, updatedAt: now, ronaldoListed, ronaldoRole,
    ronaldoReview: ronaldoReview || (!complete && counted.some((event) => event.playerId === playerId)),
    goals: confirmed.map((goal) => ({
      date: day, team: label(teams[side].name), opponent: label(teams[otherSide].name),
      competition, venue: meta.venue?.name ?? null,
      result: finalScore.every(Number.isInteger) ? finalScore.join('–') : null,
      minute: goal.minute, tags: goal.detail === 'penalty' ? ['Penal'] : [],
      description: goal.assist ? `Gol de Cristiano Ronaldo con asistencia de ${goal.assist}.` : null,
      source: PROVIDER, fixtureId: meta.id, provisional: !finalStatuses.has(status),
    })),
    events: events.filter((event) => event.decision !== 'shootout').map((event) => ({
      minute: event.minute, player: event.player,
      ronaldo: event.playerId === playerId && event.teamId === teamId && event.detail !== 'own goal',
      title: event.type === 'var' ? {
        cancelled: 'Gol anulado por el VAR', confirmed: 'Gol confirmado por el VAR', review: 'Revisión del VAR',
      }[event.decision] : event.decision === 'cancelled' ? 'Gol anulado' :
        event.decision === 'review' ? 'Gol en revisión' : event.detail === 'own goal' ? 'Autogol' :
          event.detail === 'penalty' ? 'Gol de penal' : 'Gol',
      pending: event.decision === 'review',
    })).reverse(),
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

  async details(ids, now) {
    await this.resolveTeam();
    const matches = [];
    for (const id of ids) {
      let match;
      let failure;
      try {
        const fixtures = await this.get('/fixtures', { id });
        const fixture = fixtures.find((row) => row.fixture?.id === id);
        const team = fixture && this.eligibleTeam(fixture);
        if (team) match = toMatch(fixture, team, this.playerId, now);
      } catch (error) {
        failure = error;
      }
      const alternate = schedule.fixtures.find((entry) => entry.fixtureId === id && entry.espnId);
      if (alternate && (!match || (!match.complete && match.status !== 'NS'))) {
        try {
          const response = await this.fetcher(`https://site.api.espn.com/apis/site/v2/sports/soccer/ksa.1/summary?event=${alternate.espnId}`,
            { cache: 'no-store', signal: AbortSignal.timeout(8_000) });
          const raw = response.ok && espnFixture(await response.json(), alternate, this.teamId, this.playerId);
          if (raw && (!match || (raw.fixture.status.short !== 'NS' &&
              (raw.fixture.status.elapsed >= (Number.parseInt(match.minute, 10) || 0) ||
               raw.goals.home === match.homeGoals && raw.goals.away === match.awayGoals)))) {
            match = toMatch(raw, this.teamId, this.playerId, now);
            match.source = `https://www.espn.com/soccer/match/_/gameId/${alternate.espnId}`;
            match.goals = match.goals.map((goal) => ({ ...goal, source: match.source }));
          }
        } catch (error) {
          failure ??= error;
        }
      }
      if (match) matches.push(match);
      else if (failure) throw failure;
    }
    return matches;
  }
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
    this.scheduleDelay = boundedEnv(env, 'API_FOOTBALL_FIXTURES_REFRESH_MINUTES', 180, 5) * 60_000;
    this.failure = null;
    this.failures = 0;
    this.timer = null;
    this.running = false;
    this.lastSchedule = this.snapshot.lastSchedule ?? 0;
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
    const delay = recent ? this.liveDelay : Math.min(5 * 60_000, this.scheduleDelay);
    const backoff = this.failures ? Math.min(30 * 60_000, 60_000 * 2 ** Math.min(this.failures, 5)) : 0;
    return Math.max(delay, recent ? Math.min(backoff, 5 * 60_000) : backoff);
  }

  async sync(now) {
    const matches = new Map(this.snapshot.matches.map((match) => [match.id, match]));
    const urgentIds = trackedKickoffs.filter(({ fixtureId, kickoff }) => {
      if (!fixtureId || !nearKickoff(kickoff, now)) return false;
      const match = matches.get(fixtureId);
      return !match || (liveStatuses.has(match.status) || match.status === 'NS') && shouldFetch(match, now, this.liveDelay);
    }).map(({ fixtureId }) => fixtureId);
    let error;
    let updated = false;
    if (urgentIds.length) {
      try {
        const details = await this.provider.details(urgentIds, now);
        for (const match of details) matches.set(match.id, match);
        updated = details.length > 0;
      } catch (failure) {
        error = failure;
      }
    }
    const waitingForMatch = trackedKickoffs.some(({ fixtureId, kickoff }) => nearKickoff(kickoff, now) &&
      !(fixtureId ? matches.has(fixtureId) : [...matches.values()].some((match) => Math.abs(match.kickoff - kickoff) < 30 * 60_000)));
    const refreshCalendar = !this.lastSchedule || now - this.lastSchedule >= this.scheduleDelay ||
      riyadhDate(now) !== riyadhDate(this.lastSchedule) || waitingForMatch;
    let calendarDay = this.snapshot.calendarDay;
    let lastSchedule = this.lastSchedule;
    if (refreshCalendar) {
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
        const previous = matches.get(id);
        if (previous?.updatedAt === now) continue;
        const candidate = toMatch(fixture, this.provider.eligibleTeam(fixture), this.provider.playerId, 0);
        if (previous?.status === candidate.status && (previous.hasEvents || (candidate.status === 'NS' && previous.updatedAt)) &&
            previous.kickoff === candidate.kickoff) continue;
        matches.set(id, candidate);
      }
    }
    const due = [...matches.values()].filter((match) =>
      !urgentIds.includes(match.id) && shouldFetch(match, now, this.liveDelay),
    );
    const ids = due.sort((a, b) => a.updatedAt - b.updatedAt || a.kickoff - b.kickoff)
      .slice(0, refreshCalendar ? 3 : 5).map(({ id }) => id);
    if (ids.length) {
      try {
        const details = await this.provider.details(ids, now);
        for (const match of details) matches.set(match.id, match);
        updated ||= details.length > 0;
        if (details.length !== ids.length) throw new Error('API-Football omitió partidos solicitados.');
      } catch (failure) {
        error ??= failure;
      }
    }
    if (updated) {
      const snapshot = { matches: [...matches.values()], lastSync: now, calendarDay, lastSchedule };
      await this.store.save(snapshot);
      this.snapshot = snapshot;
      this.lastSchedule = lastSchedule;
    }
    if (error) throw error;
  }

  state(now = Date.now()) {
    const live = this.snapshot.matches.find(({ status }) => liveStatuses.has(status));
    const stale = Boolean(live && now - live.updatedAt > Math.max(3 * this.liveDelay, 180_000));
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
      unresolved ||= !match.complete;
      if (!unresolved) addedGoals.push(...match.goals);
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
