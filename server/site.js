import {
  attribution, baseline, goalDetail, label, lastKnownMatch, mergeGoals, milestone, queryGoals,
} from './archive.js';
import { withBroadcasts } from './broadcasts.js';
import { withVenue } from './venues.js';
import { finalStatuses, summarizeMatches } from './football.js';
import { pendingMatch, upcomingFixtures } from './calendar.js';
import { pageSummary, robots, seoHead, sitemap } from './seo.js';
import { socialImageRoute } from './social-image.js';
import { language, locales, message } from '../public/i18n.js';
import matchObservations from '../data/match-observations.json' with { type: 'json' };

function dataForRequest({ matches, health, lastSync, stale, country, broadcastGuides }) {
  const matchDetails = (match) => withBroadcasts(withVenue(match), broadcastGuides);
  const now = Date.now();
  const available = new Map(matches.map((match) => [match.id, match]));
  for (const observed of matchObservations) {
    const current = available.get(observed.id);
    const currentFinal = finalStatuses.has(current?.status);
    const observedFinal = finalStatuses.has(observed.status);
    if (currentFinal && !observedFinal) continue;
    if (currentFinal === observedFinal && current?.updatedAt >= observed.updatedAt) {
      const sameScore = current.homeGoals === observed.homeGoals && current.awayGoals === observed.awayGoals;
      if (current.complete || !observed.complete || !sameScore) continue;
    }
    available.set(observed.id, observed);
  }
  matches = [...available.values()];
  const eligibleMatches = matches.filter((match) => match.date > baseline.date ||
    (match.date === baseline.date && match.complete && ['FT', 'AET', 'PEN'].includes(match.status)));
  const { addedGoals, liveMatch, nextMatch, lastMatch } = summarizeMatches(eligibleMatches, now);
  const goals = mergeGoals(addedGoals);
  const known = { ...lastKnownMatch, competition: label(lastKnownMatch.competition) };
  const latestMatch = lastMatch && lastMatch.date > known.date ? lastMatch : known;
  return {
    goals,
    state: {
      count: goals.length,
      milestone,
      latestGoal: goalDetail(goals.at(-1)),
      recentGoals: goals.slice(-10).reverse().map(goalDetail),
      liveMatch: matchDetails(liveMatch),
      pendingMatch: liveMatch ? null : matchDetails(pendingMatch(matches, now)),
      observation: latestMatch.status === 'OBS' ? latestMatch : null,
      nextMatch: matchDetails(nextMatch),
      upcomingMatches: upcomingFixtures(matches, now).map(matchDetails),
      lastMatch: matchDetails(latestMatch),
      country: /^[A-Z]{2}$/.test(country ?? '') ? country : null,
      attribution,
      health, lastSync, stale,
    },
  };
}

function demo(state, confirmed) {
  const goal = {
    number: baseline.number + 1, date: '2026-12-12', team: 'Al Nassr', opponent: 'Al Shabab',
    result: '2–0', minute: '68′', tags: [], provisional: true,
  };
  const liveMatch = {
    date: '2026-12-12', competition: 'Liga saudí', status: '2H',
    home: 'Al Nassr', away: 'Al Shabab', homeGoals: confirmed ? 2 : 1, awayGoals: 0,
    minute: confirmed ? '68′' : '66′', ronaldoReview: !confirmed, complete: confirmed,
    events: [
      ...(confirmed ? [{ title: 'Gol confirmado por el VAR', player: 'Cristiano Ronaldo', minute: '68′', ronaldo: true }] : []),
      { title: 'Revisión del VAR', player: 'Cristiano Ronaldo', minute: '66′', ronaldo: true, pending: !confirmed },
      { title: 'Descanso', minute: '45′', player: '1–0' },
      { title: 'Gol', minute: '18′', player: 'Al Nassr' },
    ],
  };
  return {
    ...state, demo: confirmed ? 'confirmado' : 'revision', health: 'demo', stale: false,
    count: baseline.number + (confirmed ? 1 : 0),
    latestGoal: confirmed ? goal : goalDetail(baseline),
    liveMatch, nextMatch: null,
  };
}

export const securityHeaders = {
    'Content-Security-Policy': "default-src 'self'; img-src 'self'; connect-src 'self' wss://ronaldos1000.com; frame-src https://www.youtube-nocookie.com https://widgets.sofascore.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Content-Type-Options': 'nosniff',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  };

const pages = new Set(['/', '/historial', '/fuentes', '/partido']);
const cleanPath = (path) => path.length > 1 ? path.replace(/\/$/, '') : path;
export const isSiteRoute = (path) => pages.has(cleanPath(path)) || ['/robots.txt', '/sitemap.xml', '/api'].includes(path) || path.startsWith('/api/') || path.startsWith('/social/');

const dataHeaders = { ...securityHeaders, 'Cache-Control': 'no-store' };
const json = (body, status = 200) => Response.json(body, { status, headers: { ...dataHeaders, 'X-Robots-Tag': 'noindex' } });
const crawlHeaders = (type) => ({ ...securityHeaders, 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'public, max-age=900' });
const redirect = (location) => new Response(null, { status: 302, headers: { ...dataHeaders, location } });
const validDemo = (value) => ['revision', 'confirmado'].includes(value);
const goalNumber = (value) => /^[1-9]\d{0,4}$/.test(value ?? '') ? Number(value) : 0;

function localizeTemplate(template, locale) {
  const safeCopy = (key) => message(locale, key).replace(/[&<>"]/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
  }[char]));
  const translated = template
    .replace('lang="es-CO"', 'lang="' + locales[locale].tag + '"')
    .replace(/data-copy="(\w+)">[^<]*/g, (_, key) => `data-copy="${key}">${safeCopy(key)}`)
    .replace(/(aria-label=")[^"]*(" data-copy-label="(\w+)")/g, (_, start, end, key) => start + safeCopy(key) + end);
  return locale === 'es' ? translated : translated.replace(/href="(\/(?:historial|fuentes)?)(#[^"]*)?"/g,
    (_, path, hash = '') => `href="${path}?lang=${locale}${hash}"`);
}

export async function serveSite(url, method, getFeedState, getTemplate, getSocialImage) {
  const path = cleanPath(url.pathname);
  if (!['GET', 'HEAD'].includes(method)) return new Response(null, {
    status: 405, headers: { ...dataHeaders, Allow: 'GET, HEAD' },
  });
  if (path.startsWith('/social/')) {
    const match = socialImageRoute.exec(path);
    if (!match || !getSocialImage || Number(match[1]) < baseline.number || Number(match[2]) !== milestone) {
      return new Response(null, { status: 404, headers: dataHeaders });
    }
    const headers = { ...securityHeaders, 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=31536000, immutable' };
    return new Response(method === 'HEAD' ? null : await getSocialImage(Number(match[1]), milestone, match[3]), { headers });
  }
  if (path === '/robots.txt') return new Response(robots(), { headers: crawlHeaders('text/plain') });
  const query = Object.fromEntries(url.searchParams);
  const locale = language(query.lang);
  if (path === '/partido') {
    const params = new URLSearchParams();
    if (validDemo(query.demo)) params.set('demo', query.demo);
    if (locale !== 'es') params.set('lang', locale);
    return redirect('/' + (params.size ? '?' + params : '') + '#partido');
  }
  if (pages.has(path) && path !== url.pathname) return redirect(path + url.search);
  const { goals, state } = dataForRequest(await getFeedState());
  if (path === '/sitemap.xml') return new Response(sitemap(goals), { headers: crawlHeaders('application/xml') });
  if (path === '/api/status') return json(state);
  if (path === '/api/demo') return json(demo(state, query.estado === 'confirmado'));
  if (path === '/api/goals') return json(queryGoals(goals, query));
  if (/^\/api\/goals\/[^/]+$/.test(path)) {
    const goal = goals[goalNumber(path.split('/').at(-1)) - 1];
    return goal ? json(goalDetail(goal)) : json({ error: 'El gol solicitado no está en el archivo.' }, 404);
  }
  if (!pages.has(path)) return json({ error: 'La ruta de la API no existe.' }, 404);
  const initial = { state: path === '/' && validDemo(query.demo) ? demo(state, query.demo === 'confirmado') : state };
  let goal;
  let page = 1;
  let missing = false;
  let filtered = false;
  if (path === '/historial') {
    const archived = goals[goalNumber(query.gol) - 1];
    goal = archived ? goalDetail(archived) : null;
    missing = Boolean(query.gol && !goal);
    filtered = !goal && (['q', 'team', 'competition', 'type'].some((name) => Boolean(query[name]?.trim())) || query.order === 'asc');
    initial.archive = { results: queryGoals(goals, { ...query, page: query.pagina }), selected: goal };
    page = goal || filtered ? 1 : initial.archive.results.page;
  }
  const context = {
    goal, page, missing, progress: initial.state.demo ? null : state,
    noindex: missing || filtered || Boolean(goal?.provisional || initial.state.demo),
  };
  const payload = JSON.stringify(missing ? { missing } : initial).replaceAll('<', '\\u003c');
  const html = localizeTemplate(await getTemplate(), locale)
    .replace('<!-- page-meta -->', () => seoHead(path, locale, context))
    .replace('<!-- page-content -->', () => pageSummary(path, locale, context, initial))
    .replace('<!-- initial-state -->', () => '<script type="application/json" id="initial-state">' + payload + '</script>');
  return new Response(html, { status: missing ? 404 : 200, headers: { ...dataHeaders, 'Content-Type': 'text/html; charset=utf-8' } });
}
