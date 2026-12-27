import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { parse } from 'parse5';
import { serveSite } from '../server/site.js';
import { canonicalRedirect } from '../server/seo.js';

const origin = 'https://ronaldos1000.com';
const template = () => readFile(new URL('../public/index.html', import.meta.url), 'utf8');
const request = (path) => serveSite(new URL(path, origin), 'GET',
  () => ({ matches: [], health: 'archive', lastSync: null }), template);

function elements(node, tag) {
  return [...(node.tagName === tag ? [node] : []), ...(node.childNodes ?? []).flatMap((child) => elements(child, tag))];
}

const attr = (node, name) => node.attrs.find((item) => item.name === name)?.value;

test('indexa la ficha por idioma y entrega etiquetas sociales y contenido sin ejecutar JavaScript', async () => {
  const response = await request('/historial?gol=649&lang=pt&utm_source=example');
  assert.equal(response.status, 200);
  const html = await response.text();
  const root = parse(html);
  assert.equal(attr(elements(root, 'html')[0], 'lang'), 'pt-PT');
  assert.match(elements(root, 'title')[0].childNodes[0].value, /Golo #649 de Cristiano Ronaldo/);
  const links = elements(root, 'link');
  const canonical = links.find((link) => attr(link, 'rel') === 'canonical');
  assert.equal(attr(canonical, 'href'), origin + '/historial?gol=649&lang=pt');
  assert.deepEqual(links.filter((link) => attr(link, 'rel') === 'alternate').map((link) => attr(link, 'hreflang')),
    ['es', 'en', 'pt', 'x-default']);
  const preview = elements(root, 'meta').find((meta) => attr(meta, 'property') === 'og:image');
  assert.equal(attr(preview, 'content'), origin + '/assets/social-card.jpg');
  assert.match(elements(root, 'h1')[0].childNodes[0].value, /Golo #649/);
  assert.ok(elements(root, 'a').some((link) => attr(link, 'href')?.startsWith('https://www.youtube.com/')));
});

test('publica el sitemap y excluye filtros, simulaciones y fichas inexistentes', async () => {
  const [robots, sitemap, filtered, demo, missing] = await Promise.all([
    request('/robots.txt'), request('/sitemap.xml'), request('/historial?q=Juventus'), request('/?demo=confirmado'),
    request('/historial?gol=1200'),
  ]);
  assert.match(await robots.text(), /Sitemap: https:\/\/ronaldos1000\.com\/sitemap\.xml/);
  assert.match(sitemap.headers.get('content-type'), /^application\/xml/);
  const xml = await sitemap.text();
  assert.match(xml, /historial\?gol=1&amp;lang=en<\/loc>/);
  assert.match(xml, /historial\?gol=989&amp;lang=pt<\/loc>/);
  assert.doesNotMatch(xml, /demo=|gol=1200/);
  assert.doesNotMatch(xml, /workers\.dev/);
  assert.equal(missing.status, 404);
  for (const response of [filtered, demo, missing]) {
    assert.match(await response.text(), /name="robots" content="noindex,follow"/);
  }
});

test('la migración conserva la ficha y el idioma, y fuerza el dominio HTTPS principal', () => {
  const path = '/historial?gol=649&lang=pt';
  for (const previous of ['https://cr7.cuadriva.workers.dev', 'https://www.ronaldos1000.com', 'http://ronaldos1000.com']) {
    assert.equal(canonicalRedirect(new URL(previous + path)).href, origin + path);
  }
  assert.equal(canonicalRedirect(new URL(origin + path)), null);
  assert.equal(canonicalRedirect(new URL('https://cr7.cuadriva.workers.dev//otro.example')).origin, origin);
  assert.equal(canonicalRedirect(new URL('http://localhost:3000/')), null);
});

test('el doblete ante Al Fayha muestra dos remates y clips individuales', async () => {
  const expected = [
    [990, '66′', 'Cabeza', '3–1', '/ja-so-faltam-10-'],
    [991, '82′', 'Izquierda', '4–2', '/cristiano-ronaldo-bisa-'],
  ];
  for (const [number, minute, tag, score, videoPath] of expected) {
    const response = await request(`/api/goals/${number}`);
    assert.equal(response.status, 200);
    const goal = await response.json();
    assert.equal(goal.minute, minute);
    assert.deepEqual(goal.tags, [tag]);
    assert.equal(goal.score, score);
    assert.equal(goal.result, '4–2');
    assert.equal(goal.video.singleGoal, true);
    assert.ok(new URL(goal.video.url).pathname.includes(videoPath));
    assert.ok(goal.translations.en.description);
    assert.ok(goal.translations.pt.description);
  }
});

test('la vista previa de portada usa el contador real y cambia la imagen con cada gol', async () => {
  const fixture = { id: 99, date: '2026-12-17', kickoff: Date.parse('2026-12-17T16:00Z'),
    status: 'FT', complete: true, goals: [{ date: '2026-12-17', team: 'Al Nassr', opponent: 'Otro equipo',
      competition: 'Liga saudí', tags: [], minute: '45′', provisional: false }] };
  function readMeta(root, key, attribute) {
    return attr(elements(root, 'meta').find((element) => attr(element, attribute) === key), 'content');
  }
  for (const [matches, count, percent] of [[[], 991, '0,9'], [[fixture], 992, '0,8']]) {
    const response = await serveSite(new URL('/', origin), 'GET', () => ({ matches }), template);
    const root = parse(await response.text());
    const title = `Cristiano Ronaldo: ${count} de 1.000 goles`;
    const description = `Le falta el ${percent} %.`;
    const image = origin + `/social/cr7-${count}-1000-es.png`;
    assert.equal(readMeta(root, 'og:title', 'property'), title);
    assert.equal(readMeta(root, 'twitter:title', 'name'), title);
    assert.equal(readMeta(root, 'og:description', 'property'), description);
    assert.equal(readMeta(root, 'twitter:description', 'name'), description);
    assert.equal(readMeta(root, 'og:image', 'property'), image);
    assert.equal(readMeta(root, 'twitter:image', 'name'), image);
  }
  const response = await request('/?lang=pt');
  const root = parse(await response.text());
  assert.equal(readMeta(root, 'og:description', 'property'), 'Falta 0,9%.');
  assert.match(readMeta(root, 'og:image', 'property'), /-pt\.png$/);
});

test('publica transmisiones del partido exacto por país y guías para los próximos', async () => {
  const live = {
    id: -6456726, date: '2026-12-20', kickoff: Date.parse('2026-12-20T16:00Z'),
    home: 'Al Nassr FC', away: 'Al Kholood', competition: 'Supercopa saudí',
    status: '1H', goals: [],
  };
  const next = {
    ...live, id: 6456727, date: '2027-01-01', kickoff: Date.now() + 24 * 60 * 60_000,
    away: 'Al Hilal', competition: 'Liga saudí', status: 'NS',
  };
  const response = await serveSite(new URL('/api/status', origin), 'GET',
    () => ({ matches: [live, next], country: 'CO' }), template);
  const state = await response.json();
  assert.equal(state.country, 'CO');
  assert.equal(state.liveMatch.venue.name, 'Jaber Al-Ahmad International Stadium');
  assert.equal(state.liveMatch.venue.city, 'Al-Ardiya');
  assert.equal(state.liveMatch.broadcast.countries.CO[0].url, 'https://www.youtube.com/watch?v=WvoigguV5ks');
  assert.equal(state.liveMatch.broadcast.countries.BR[0].name, 'Canal GOAT');
  const upcoming = state.upcomingMatches.find(({ away }) => away === 'Al Hilal');
  assert.deepEqual(upcoming.broadcast.countries, {});
  assert.match(upcoming.broadcast.guide, /spl\.com\.sa/);
});

test('las guías por país enriquecen solo el partido y la competición correspondientes', async () => {
  const { loadBroadcastGuides, withBroadcasts } = await import('../server/broadcasts.js');
  const utcTime = '2027-01-01T16:30:00.000Z';
  const now = Date.parse('2026-12-27T16:40:00Z');
  const match = { home: 'Al Nassr', away: 'Al-Hilal FC', competition: 'Liga saudí', kickoff: Date.parse(utcTime) };
  const fixture = {
    utcTime, home: { name: 'Al Nassr FC' }, away: { name: 'Al Hilal' }, leagueName: 'Saudi Pro League',
    channels: [{ name: 'FOX Sports 2' }, { name: 'Canal Local' }],
  };
  const fetcher = async (url) => {
    const market = url.pathname.split('/').at(-1);
    if (market === 'co') return new Response(null, { status: 503 });
    const matches = market === 'us' ? [fixture] : [];
    const props = { pageProps: { fallback: { [`tvguide-groups:${market}`]: { 20270101: [{ matches }] } } } };
    return new Response(`<script id="__NEXT_DATA__">${JSON.stringify({ props })}</script>`);
  };
  const previous = { CO: { checkedAt: now - 60_000, days: ['20270101'], entries: [] } };
  const listings = await loadBroadcastGuides(previous, now, fetcher);
  const { broadcast } = withBroadcasts(match, listings);
  assert.deepEqual(broadcast.countries.US.map(({ name }) => name), ['FOX Sports 2', 'Canal Local']);
  assert.equal(broadcast.countries.US[1].url, undefined);
  assert.equal(broadcast.countries.CO, undefined);
  assert.match(broadcast.directories.CO, /tv-guide\/co$/);
  assert.deepEqual(withBroadcasts({ ...match, competition: 'Supercopa saudí' }, listings).broadcast.countries, {});
  assert.deepEqual(withBroadcasts({ ...match, kickoff: match.kickoff + 24 * 3_600_000 }, listings).broadcast.countries, {});
});
