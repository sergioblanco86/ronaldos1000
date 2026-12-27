import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { goalCopy, labelName } from '../public/i18n.js';
import { archiveGoals, baseline, mergeGoals, queryGoals } from '../server/archive.js';
import { pendingMatch, upcomingFixtures } from '../server/calendar.js';
import { ApiFootball, MatchFeed, isOfficialFixture, summarizeMatches, toMatch } from '../server/football.js';
import { openStore } from '../server/store.js';
import { verifiedSecondHalfClock } from '../server/flashscore.js';

const teamId = 101;
const opponentId = 102;
const playerId = 874;
const now = Date.parse('2026-12-12T17:05:00Z');
const goal = (elapsed, id = playerId, detail = 'Normal Goal', team = teamId) => ({
  time: { elapsed, extra: null },
  type: 'Goal', detail, team: { id: team },
  player: { id, name: id === playerId ? 'Cristiano Ronaldo' : 'Otro jugador' },
});
const varDecision = (elapsed, detail) => ({
  ...goal(elapsed), type: 'Var', detail,
});

test('la convocatoria solo se confirma con el jugador en la planilla del equipo correcto', () => {
  const listed = [{ player: { id: playerId } }];
  const convert = (lineups) => toMatch(rawMatch('NS', null, null, undefined, { lineups }), teamId, playerId, now);
  assert.equal(convert([]).ronaldoListed, false);
  assert.equal(convert([{ team: { id: opponentId }, startXI: listed }]).ronaldoListed, false);
  assert.equal(convert([{ team: { id: teamId }, startXI: listed }]).ronaldoListed, true);
  assert.equal(convert([{ team: { id: teamId }, substitutes: listed }]).ronaldoListed, true);
  const startXI = Array.from({ length: 11 }, (_, index) => ({ player: { id: index + 200 } }));
  assert.equal(convert([{ team: { id: teamId }, startXI }]).ronaldoRole, null);
  const substitutes = [{ player: { id: 300 } }];
  assert.equal(convert([{ team: { id: teamId }, startXI, substitutes }]).ronaldoRole, 'out');
  assert.equal(convert([{ team: { id: teamId }, startXI, substitutes: listed }]).ronaldoRole, 'bench');
});

test('el calendario oficial se completa con la planilla sin duplicar encuentros ni mostrar aplazados', () => {
  const kickoff = Date.parse('2026-12-16T16:00:00Z');
  const moved = { home: 'Al-Fayha FC', away: 'Al-Nassr', competition: 'Liga saudí',
    kickoff: kickoff + 3_600_000, status: 'NS', ronaldoListed: true };
  const current = upcomingFixtures([moved], now);
  assert.equal(current.length, 2);
  assert.equal(current[0].kickoff, moved.kickoff);
  assert.equal(current[0].ronaldoListed, true);
  assert.equal(current[1].ronaldoListed, false);
  assert.ok(upcomingFixtures([{ ...moved, status: 'PST' }], now).every(({ home }) => home !== 'Al Fayha'));
  assert.ok(upcomingFixtures([moved], moved.kickoff).every((match) => match.kickoff > moved.kickoff));
});

test('un partido que empieza antes de la hora publicada desaparece de Próximos', () => {
  const publishedKickoff = Date.parse('2026-12-16T16:00:00Z');
  const requestTime = publishedKickoff - 30 * 60_000;
  const live = { id: 801, home: 'Al-Fayha FC', away: 'Al-Nassr', competition: 'Pro League',
    kickoff: requestTime - 10 * 60_000, status: '1H' };
  const stale = { ...live, id: 802, home: 'Al Nassr', away: 'Al Fayha', kickoff: publishedKickoff, status: 'NS' };
  const differentCompetition = { ...stale, id: 803, competition: 'Supercopa saudí', kickoff: publishedKickoff + 24 * 3_600_000 };
  const current = upcomingFixtures([live, stale, differentCompetition], requestTime);
  assert.deepEqual(current.map(({ competition }) => competition), ['Supercopa saudí', 'Supercopa saudí']);
  assert.equal(current[0].kickoff, differentCompetition.kickoff);
  assert.equal(current[1].away, 'Al Kholood');
  assert.equal(upcomingFixtures([], publishedKickoff)[0].away, 'Al Kholood');
  assert.equal(pendingMatch([], publishedKickoff).ronaldoRole, 'starter');
  assert.equal(pendingMatch([live], publishedKickoff), null);
});

test('guarda el marcador y la alineación aunque falle una consulta del calendario', async () => {
  const kickoff = '2026-12-16T16:00:00Z';
  const duringMatch = Date.parse('2026-12-16T16:45:00Z');
  const fixture = rawMatch('HT', 0, 0, [], {
    fixture: { id: 1603109, date: kickoff, status: { short: 'HT', elapsed: 45 } },
    lineups: [{ team: { id: teamId }, startXI: [{ player: { id: playerId } }] }],
  });
  let snapshot = { matches: [], calendarDay: '2026-12-14' };
  const provider = new ApiFootball('test-key', {
    env: { API_FOOTBALL_TEAM_ID: teamId },
    fetcher: async (url) => {
      if (url.searchParams.get('id') === '1603109') return Response.json({ response: [fixture] });
      if (url.searchParams.get('date') === '2026-12-16') return Response.json({ response: [fixture] });
      return new Response(null, { status: 429 });
    },
  });
  const feed = new MatchFeed({ get: () => snapshot, save: (state) => { snapshot = state; } }, provider);
  await assert.rejects(feed.sync(duringMatch), /HTTP 429/);
  assert.equal(snapshot.calendarDay, '2026-12-14');
  assert.equal(snapshot.matches[0].updatedAt, duringMatch);
  assert.equal(snapshot.matches[0].ronaldoRole, 'starter');
  assert.equal(summarizeMatches(snapshot.matches, duringMatch).liveMatch.status, 'HT');
});

test('recupera goles y resultado final desde ESPN cuando el proveedor limita la consulta', async () => {
  const kickoff = '2026-12-16T16:00Z';
  const goal = (minute) => ({
    scoringPlay: true, type: { text: 'Goal' }, clock: { displayValue: `${minute}'` },
    team: { id: '817' }, participants: [{ athlete: { id: '22774', displayName: 'Cristiano Ronaldo' } }],
  });
  const summary = {
    header: { id: '401900852', competitions: [{ date: kickoff,
      status: { displayClock: '90+5', type: { name: 'STATUS_FULL_TIME' } },
      competitors: [
        { id: '21827', homeAway: 'home', team: { displayName: 'Al Fayha' }, score: '0' },
        { id: '817', homeAway: 'away', team: { displayName: 'Al Nassr' }, score: '2' },
      ],
    }] },
    keyEvents: [goal(66), goal(82)],
  };
  const provider = new ApiFootball('test-key', {
    env: { API_FOOTBALL_TEAM_ID: 2939 },
    async fetcher(url, options) {
      if (new URL(url).hostname === 'v3.football.api-sports.io') return new Response(null, { status: 429 });
      assert.equal(options.headers, undefined);
      return Response.json(summary);
    },
  });
  const [match] = await provider.details([1603109], Date.parse(kickoff) + 2 * 3_600_000);
  assert.equal(match.status, 'FT');
  assert.equal(match.complete, true);
  assert.deepEqual(match.goals.map((goal) => goal.minute), ['66′', '82′']);
  assert.ok(match.goals.every((goal) => !goal.provisional));
});

function rawMatch(status, home, away, events, changes = {}) {
  return {
    fixture: { id: 701, date: '2026-12-12T16:00:00+00:00', status: { short: status, elapsed: 66 }, venue: { name: 'Al-Awwal Park' } },
    league: { name: 'Pro League', country: 'Saudi-Arabia' },
    teams: { home: { id: teamId, name: 'Al-Nassr' }, away: { id: opponentId, name: 'Al Shabab' } },
    goals: { home, away }, events,
    ...changes,
  };
}

test('el archivo contiene los goles 1–989 con resultados y cortes correctos', () => {
  const goals = mergeGoals([]);
  assert.equal(archiveGoals.length, 988);
  assert.equal(goals.length, 989);
  assert.ok(goals.every((entry, index) => entry.number === index + 1));
  assert.equal(goals[0].opponent, 'Moreirense');
  assert.equal(goals[988].score, '1–1');
  assert.equal(goals[988].result, '2–1');
  assert.equal(goals[988].minute, '58′');
  assert.equal(queryGoals(goals, { q: 'gol #989' }).goals[0].number, 989);
  assert.equal(queryGoals(goals, { q: '2002' }).total, 5);
  assert.ok(queryGoals(goals, { type: 'Izquierda', q: '2018' }).goals.some((g) => g.number === 656));
  assert.deepEqual(queryGoals(goals, { type: 'Chilena' }).goals.map((g) => g.number), [910, 649]);
  assert.equal(queryGoals(goals, { q: 'Croacia', team: 'Portugal' }).goals.some((g) => g.number === 900), true);
});

test('el archivo admite búsquedas y fichas en español, inglés y portugués', () => {
  const goals = mergeGoals([]);
  for (const q of ['gol #989', 'goal #989', 'golo #989']) {
    assert.equal(queryGoals(goals, { q }).goals[0].number, 989);
  }
  for (const q of ['chilena', 'bicycle kick', 'pontapé de bicicleta']) {
    assert.deepEqual(queryGoals(goals, { q }).goals.map((g) => g.number), [910, 649]);
  }
  assert.equal(queryGoals(goals, { q: 'Espanha', team: 'Portugal' }).total, 4);
  assert.equal(labelName('International friendly', 'pt'), 'Amigável internacional');
  assert.match(goalCopy(goals[0], 'description', 'pt'), /primeiro golo/);
  assert.match(goalCopy(goals.at(-1), 'description', 'en'), /assist from João Félix/);
});

test('cada ficha del 1 al 989 enlaza su video e identifica el remate', () => {
  const goals = mergeGoals([]);
  for (const { number, tags, minute, detailSource, video } of goals) {
    assert.ok(tags.length, `Remate del gol ${number}`);
    assert.match(minute, /^\d+(?:\+\d+)?′$/);
    assert.equal(new URL(detailSource).protocol, 'https:');
    const url = new URL(video.url);
    assert.equal(url.hostname, 'www.youtube.com');
    assert.equal(url.searchParams.get('v'), video.youtubeId);
    assert.equal(Number((url.searchParams.get('t') ?? '0').replace(/s$/, '')), video.start ?? 0);
  }
  assert.deepEqual(goals[114].tags, ['Muslo']);
  assert.equal(goals[648].video.start, 35);
  assert.equal(goals[25].result, '1–0');
  assert.equal(goals[637].result, '3–1');
  assert.deepEqual(goals.at(-1).tags, ['Derecha']);
});

test('la reproducción se detiene en la siguiente jugada indexada del mismo video', () => {
  const goals = mergeGoals([]);
  const [first, second] = goals.slice(647, 649);
  assert.equal(first.video.youtubeId, second.video.youtubeId);
  assert.equal(first.video.end, second.video.start);
  assert.equal(second.video.end, undefined);
  assert.equal(goals[654].video.end, goals[655].video.start);
  assert.equal(goals.at(-1).video.end, undefined);
  for (const { video } of goals) {
    assert.ok(video.end === undefined || video.end > (video.start ?? 0));
  }
});

test('la API puede registrar el 989 en el 59′ sin crear un duplicado', () => {
  const match = toMatch(rawMatch('FT', 2, 1, [goal(28, 100, 'Normal Goal', opponentId), goal(59), goal(84, 123)]),
    teamId, playerId, now);
  assert.equal(match.complete, true);
  const totals = mergeGoals(match.goals);
  assert.equal(totals.length, 989);
  assert.equal(totals.at(-1).number, 989);
  assert.equal(totals.at(-1).minute, '58′');

  const next = mergeGoals([...match.goals, { ...baseline, date: '2026-12-19', opponent: 'Al Hilal' }]);
  assert.equal(next.at(-1).number, 990);
  const ambiguous = mergeGoals([{ ...match.goals[0], minute: '75′' }]);
  assert.equal(ambiguous.length, 989);
});

test('conserva un gol previo mientras el VAR revisa el siguiente y acepta o revierte al resolverse', () => {
  const first = goal(25);
  const second = goal(63);
  const pending = toMatch(rawMatch('2H', 2, 0, [first, second, varDecision(64, 'Goal under review')]), teamId, playerId, now);
  assert.equal(pending.ronaldoReview, true);
  assert.equal(summarizeMatches([pending], now).addedGoals.length, 1);

  const cleared = toMatch(rawMatch('2H', 2, 0, [first, second, varDecision(65, 'Goal confirmed')]), teamId, playerId, now);
  assert.equal(cleared.ronaldoReview, false);
  assert.equal(cleared.goals.length, 2);

  const cancelled = toMatch(rawMatch('2H', 1, 0, [first, second, varDecision(65, 'Goal cancelled')]), teamId, playerId, now);
  assert.equal(cancelled.complete, true);
  assert.equal(cancelled.goals.length, 1);
  assert.equal(cancelled.events[0].title, 'Gol anulado por el VAR');
});

test('excluye penales fallados, autogoles y lanzamientos de tanda', () => {
  const events = [goal(10, playerId, 'Own Goal', opponentId), goal(15, playerId, 'Missed Penalty'),
    goal(46, playerId, 'Penalty'), goal(120, playerId, 'Penalty')];
  const result = toMatch(rawMatch('PEN', 1, 1, events, {
    score: { extratime: { home: 1, away: 1 }, penalty: { home: 4, away: 3 } },
  }), teamId, playerId, now);
  assert.equal(result.complete, true);
  assert.deepEqual(result.goals.map(({ minute }) => minute), ['46′']);
  assert.equal(result.homePenalties, 4);
  assert.equal(result.events.some(({ minute }) => minute === '120′'), false);
});

test('evita numerar goles posteriores ante un partido anterior con datos incompletos', () => {
  const incomplete = toMatch(rawMatch('FT', 1, 0, []), teamId, playerId, now);
  const later = { ...toMatch(rawMatch('FT', 1, 0, [goal(58)]), teamId, playerId, now), kickoff: now + 600_000 };
  assert.equal(incomplete.complete, false);
  assert.equal(summarizeMatches([later, incomplete], now).addedGoals.length, 0);
});

test('detecta una competición oficial y descarta amistosos y ligas de otros países', () => {
  const fixture = rawMatch('FT', 1, 0, [goal(58)]);
  assert.equal(isOfficialFixture(fixture, teamId), true);
  assert.equal(isOfficialFixture({ ...fixture, league: { name: 'Club Friendlies', country: 'World' } }, teamId), false);
  assert.equal(isOfficialFixture({ ...fixture, league: { name: 'Pro League', country: 'Belgium' } }, teamId), false);
  assert.equal(isOfficialFixture({ ...fixture, league: { name: 'World Cup - Qualification Europe', country: 'World' } }, teamId, true), true);
  assert.equal(isOfficialFixture({ ...fixture, league: { name: 'Friendlies', country: 'World' } }, teamId, true), true);
});

test('consulta calendario y detalle, y conserva la última sincronización correcta tras un fallo', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'cr7-feed-'));
  const store = openStore(folder);
  t.after(() => {
    store.close();
    rmSync(folder, { recursive: true, force: true });
  });
  const calls = [];
  let outage = false;
  const provider = new ApiFootball('test-key', {
    async fetcher(url, options) {
      assert.equal(options.headers['x-apisports-key'], 'test-key');
      calls.push(url);
      if (outage) return new Response('down', { status: 503 });
      if (url.pathname === '/teams') return Response.json({
        response: [{ team: { id: teamId, name: 'Al Nassr', country: 'Saudi-Arabia', national: false } }],
      });
      if (url.searchParams.get('id') === '701') return Response.json({ response: [rawMatch('2H', 1, 0, [goal(58)])] });
      const fixtures = {
        '2026-12-12': [rawMatch('2H', 1, 0)],
        '2026-12-13': [{
          fixture: { id: 702, date: '2026-12-13T18:00:00+00:00', status: { short: 'NS' } },
          league: { name: 'UEFA Nations League', country: 'World' },
          teams: { home: { id: 27, name: 'Portugal' }, away: { id: 14, name: 'Spain' } },
        }],
      };
      return Response.json({ response: fixtures[url.searchParams.get('date')] ?? [] });
    },
  });
  provider.teamId = null;
  provider.playerId = playerId;
  provider.overrideSeason = null;
  const feed = new MatchFeed(store, provider);
  await feed.sync(now);
  assert.equal(feed.state(now).matches[0].goals[0].minute, '58′');
  assert.equal(feed.state(now).matches[1].home, 'Portugal');
  assert.deepEqual(calls.slice(1).map(({ searchParams }) => searchParams.get('date') ?? searchParams.get('id')),
    ['2026-12-12', '2026-12-13', '701']);
  assert.equal(store.get().lastSync, now);
  outage = true;
  await assert.rejects(feed.sync(now + feed.liveDelay), /HTTP 503/);
  assert.equal(store.get().lastSync, now);
  assert.equal(feed.state(now + feed.liveDelay).matches[0].homeGoals, 1);

  outage = false;
  const midnight = Date.parse('2026-12-12T21:00:00Z');
  await feed.sync(midnight);
  assert.equal(store.get().calendarDay, '2026-12-12');
  const beforeRestart = calls.length;
  const restarted = new MatchFeed(store, provider);
  await restarted.sync(midnight + 60_000);
  assert.equal(calls.length, beforeRestart);
  await restarted.sync(midnight + restarted.scheduleDelay);
  assert.deepEqual(calls.slice(beforeRestart).filter(({ searchParams }) => searchParams.has('date'))
    .map(({ searchParams }) => searchParams.get('date')),
    ['2026-12-13', '2026-12-14']);
});

test('descubre un partido nuevo con ESPN, conserva sus goles durante un retraso y reconcilia ambos proveedores', async () => {
  const kickoff = '2027-01-01T16:30:00Z';
  const start = Date.parse(kickoff);
  const espnId = '401900840';
  const apiId = 801;
  const play = (minute, team, athlete, displayName) => ({
    scoringPlay: true, type: { text: 'Goal' }, clock: { displayValue: String(minute) },
    team: { id: team }, participants: [{ athlete: { id: athlete, displayName } }],
  });
  const first = play(28, '817', '22774', 'Cristiano Ronaldo');
  const second = play(65, '817', '22774', 'Cristiano Ronaldo');
  const awayGoal = play(79, '9823', '55', 'Al Hilal player');
  const competitors = [
    { id: '817', homeAway: 'home', team: { displayName: 'Al Nassr' }, score: '1' },
    { id: '9823', homeAway: 'away', team: { displayName: 'Al Hilal' }, score: '0' },
  ];
  const competition = {
    date: kickoff, competitors,
    status: { displayClock: "30'", type: { name: 'STATUS_FIRST_HALF' } },
  };
  let plays = [first];
  let restored = false;
  let snapshot = { matches: [], calendarDay: '2026-12-30' };
  const stored = { get: () => snapshot, save: (value) => { snapshot = value; } };
  const provider = new ApiFootball('test-key', {
    env: { API_FOOTBALL_TEAM_ID: teamId },
    async fetcher(url, options) {
      if (url.hostname === 'v3.football.api-sports.io') {
        if (!restored) return Response.json({ errors: { rateLimit: 'Limit reached' } });
        const fixture = rawMatch('FT', 2, 1, [goal(28), goal(65), goal(79, 55, 'Normal Goal', opponentId)], {
          fixture: { id: apiId, date: kickoff, status: { short: 'FT', elapsed: 90 } },
          teams: { home: { id: teamId, name: 'Al-Nassr' }, away: { id: opponentId, name: 'Al-Hilal FC' } },
        });
        return Response.json({ response: [fixture] });
      }
      assert.equal(options.headers, undefined);
      if (url.searchParams.get('event') === espnId) {
        return Response.json({
          header: { id: espnId, competitions: [competition] }, keyEvents: plays,
          rosters: [{ team: { id: '817' }, roster: [{ athlete: { id: '22774' }, starter: true }] }],
        });
      }
      return Response.json({ events: [{ id: espnId, uid: 's:600~l:21231~e:' + espnId, competitions: [competition] }] });
    },
  });
  const feed = new MatchFeed(stored, provider);
  const current = (time) => summarizeMatches(snapshot.matches, time);
  const numbers = (time) => mergeGoals(current(time).addedGoals).slice(989).map(({ number }) => number);

  let clock = start + 30 * 60_000;
  await feed.sync(clock);
  assert.equal(current(clock).liveMatch.homeGoals, 1);
  assert.equal(current(clock).liveMatch.ronaldoRole, 'starter');
  assert.deepEqual(numbers(clock), [990]);

  clock += 36 * 60_000;
  competition.status = { displayClock: "66'", type: { name: 'STATUS_SECOND_HALF' } };
  competitors[0].score = '2';
  await feed.sync(clock);
  assert.equal(current(clock).liveMatch.homeGoals, 2);
  assert.deepEqual(numbers(clock), [990]);

  clock += feed.liveDelay;
  plays = [second, first];
  await feed.sync(clock);
  assert.deepEqual(current(clock).addedGoals.map(({ minute }) => minute), ['28′', '65′']);

  clock += 35 * 60_000;
  competitors[1].score = '1';
  competition.status = { displayClock: "90'+4'", type: { name: 'STATUS_FULL_TIME' } };
  plays = [awayGoal, second, first];
  await feed.sync(clock);
  assert.equal(current(clock).liveMatch, null);
  assert.equal(current(clock).lastMatch.awayGoals, 1);
  assert.deepEqual(numbers(clock), [990, 991]);
  assert.ok(current(clock).addedGoals.every(({ provisional }) => !provisional));

  restored = true;
  clock += feed.scheduleDelay;
  await new MatchFeed(stored, provider).sync(clock);
  assert.equal(snapshot.matches.length, 1);
  assert.equal(snapshot.matches[0].id, -Number(espnId));
  assert.equal(snapshot.matches[0].apiId, apiId);
  assert.deepEqual(numbers(clock), [990, 991]);
});

test('la Supercopa se actualiza desde FotMob cuando ESPN no cubre el partido', async () => {
  const kickoff = '2026-12-20T16:00:00Z';
  const matchId = '6456726';
  const home = { id: 101918, name: 'Al Nassr FC', score: 0 };
  const away = { id: 1523706, name: 'Al Kholood', score: 0 };
  const pageUrl = '/matches/al-nassr-fc-vs-al-kholood/gv0d6tk6#' + matchId;
  const status = { utcTime: kickoff, started: false, finished: false };
  const general = { matchId, leagueId: 10074, matchTimeUTCDate: kickoff };
  const lineup = { lineupType: 'lastStarting11', homeTeam: { starters: [{ id: 30893 }] } };
  const events = [];
  let primaryRestart = false;
  const header = { teams: [home, away], status };
  const html = (pageProps) => new Response(
    '<script id="__NEXT_DATA__" type="application/json">' + JSON.stringify({ props: { pageProps } }) + '</script>',
  );
  const provider = new ApiFootball('test-key', {
    env: { API_FOOTBALL_TEAM_ID: teamId },
    async fetcher(url) {
      if (url.hostname === 'v3.football.api-sports.io') {
        if (!primaryRestart || url.searchParams.get('id') !== '1658605') return new Response(null, { status: 429 });
        return Response.json({ response: [rawMatch('2H', 1, 0, [goal(27)], {
          league: { name: 'Super Cup', country: 'Saudi Arabia' },
          fixture: { id: 1658605, date: kickoff, status: { short: '2H', elapsed: 46 } },
          teams: { home: { id: teamId, name: home.name }, away: { id: opponentId, name: away.name } },
        })] });
      }
      if (url.hostname === 'site.api.espn.com') return Response.json({ events: [] });
      if (url.pathname.startsWith('/leagues/')) {
        return html({ fixtures: { allMatches: [{ id: matchId, status, home, away, pageUrl }] } });
      }
      return html({ general, header, content: { matchFacts: { events: { events } }, lineup } });
    },
  });
  let snapshot = { matches: [], calendarDay: '2026-12-19' };
  const stored = { get: () => snapshot, save: (state) => { snapshot = state; } };
  const feed = new MatchFeed(stored, provider);
  await feed.sync(Date.parse('2026-12-20T15:25:00Z'));
  assert.equal(snapshot.matches[0].status, 'NS');
  assert.equal(snapshot.matches[0].ronaldoListed, false);

  status.started = true;
  status.halfs = { firstHalfStarted: '16:00' };
  lineup.lineupType = 'standard';
  home.score = 1;
  events.push({
    type: 'Goal', time: 27, isHome: true, player: { id: 30893, name: 'Cristiano Ronaldo' },
    shotmapEvent: { shotType: 'LeftFoot' },
  });
  events.push(
    { type: 'Card', card: 'Yellow', time: 25, isHome: false, player: { name: 'Rival' } },
    { type: 'Substitution', time: 26, isHome: true, swap: [{ name: 'Entra' }, { name: 'Sale' }] },
  );
  await feed.sync(Date.parse('2026-12-20T16:28:00Z'));
  assert.equal(feed.nextDelay(Date.parse('2026-12-20T16:28:00Z')), 20_000);
  assert.deepEqual(snapshot.matches[0].events.map(({ title }) => title),
    ['Gol', 'Sustitución', 'Tarjeta amarilla', 'Inicio del partido']);
  assert.equal(snapshot.matches[0].status, '1H');
  assert.equal(snapshot.matches[0].ronaldoRole, 'starter');
  assert.deepEqual(snapshot.matches[0].goals[0].tags, ['Izquierda']);

  snapshot.matches[0] = { ...snapshot.matches[0], status: '2H', minute: '49′' };
  status.halfs = {
    firstHalfStarted: '20.12.2026 16:00:00',
    firstHalfEnded: '20.12.2026 16:48:03',
    secondHalfStarted: '20.12.2026 16:49:20',
  };
  status.liveTime = { short: '52′' };
  await feed.sync(Date.parse('2026-12-20T16:56:00Z'));
  assert.equal(snapshot.matches[0].status, 'HT');
  assert.equal(snapshot.matches[0].minute, null);
  assert.equal(snapshot.matches[0].events[0].title, 'Descanso');
  assert.ok(!snapshot.matches[0].events.some(({ title }) => title === 'Inicio del segundo tiempo'));

  const afterRestart = Date.parse('2026-12-20T16:56:40Z');
  const halted = { ...snapshot.matches[0], apiId: 1658605, lastPrimaryAt: afterRestart - 35_000 };
  primaryRestart = true;
  const [correct] = await provider.details([halted.id], afterRestart, new Map([[halted.id, halted]]));
  assert.equal(correct.status, '2H');
  assert.equal(correct.minute, '46′');
  assert.equal(correct.clockSuspect, true);
  primaryRestart = false;

  status.halfs.secondHalfStarted = '20.12.2026 17:03:03';
  status.liveTime.short = '47′';
  await feed.sync(Date.parse('2026-12-20T17:05:00Z'));
  assert.equal(snapshot.matches[0].status, '2H');
  assert.equal(snapshot.matches[0].minute, '47′');

  status.finished = true;
  status.reason = { short: 'PEN' };
  away.score = 1;
  events.push(
    { type: 'Goal', time: 82, isHome: false, player: { id: 22, name: 'Rival' } },
    { type: 'Goal', time: 120, isHome: true, player: { id: 30893 },
      isPenaltyShootoutEvent: true, penShootoutScore: [5, 4] },
  );
  await feed.sync(Date.parse('2026-12-20T18:20:00Z'));
  const match = snapshot.matches[0];
  assert.equal(match.status, 'PEN');
  assert.equal(match.complete, true);
  assert.equal(match.homePenalties, 5);
  assert.equal(match.goals.length, 1);
  assert.equal(match.goals[0].provisional, false);
});


test('solo calcula el minuto desde el inicio del segundo tiempo del partido correcto', async () => {
  const entry = { home: 'Al Nassr FC', away: 'Al Kholood', kickoff: Date.parse('2026-12-20T16:00:00Z') };
  const now = Date.parse('2026-12-20T17:13:29Z');
  const game = {
    event_id_c: 'SO689WUH', eventStageId: 13, eventStageStartTime: Date.parse('2026-12-20T17:04:42Z') / 1000,
    participantsData: { home: [{ name: 'Al Nassr' }], away: [{ name: 'Al Kholood' }] },
  };
  const fetcher = async () => new Response(`<script>window.environment = ${JSON.stringify(game)};</script>`);
  assert.equal((await verifiedSecondHalfClock(fetcher, entry, now))?.elapsed, 54);
  game.eventStageId = 38;
  assert.equal(await verifiedSecondHalfClock(fetcher, entry, now), null);
  game.eventStageId = 13;
  game.eventStageStartTime = (now + 1_000) / 1000;
  assert.equal(await verifiedSecondHalfClock(fetcher, entry, now), null);
});
