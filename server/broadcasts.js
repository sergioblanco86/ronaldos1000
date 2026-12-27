import { normalize } from './archive.js';
import { fixtureTeam, sameProviderFixture } from './espn.js';
import { readFotmobPage } from './fotmob.js';
import broadcasts from '../data/broadcasts.json' with { type: 'json' };

const calendar = broadcasts.map((entry) => ({ ...entry, kickoff: Date.parse(entry.kickoff) }));
const markets = ['CO', 'MX', 'BR', 'PT', 'US', 'ES'];
const staleGuideLimit = 6 * 3_600_000;
export const tvGuideInterval = 15 * 60_000;
const guidePath = (country) => `/es/tv-guide/${country.toLowerCase()}`;
const guides = new Map([
  ['liga saudi', 'https://www.spl.com.sa/en/news/where-to-watch'],
  ['champions de asia elite', 'https://www.the-afc.com/en/club/afc_champions_league_elite/where_to_watch.html/'],
]);
const leagues = new Map([
  ['saudi pro league', 'Liga saudí'],
  ['afc champions league elite', 'Champions de Asia Élite'],
  ['afc champions league elite west', 'Champions de Asia Élite'],
  ['afc champions league two', 'Champions de Asia 2'],
  ['uefa nations league', 'Liga de Naciones UEFA'],
]);
const tracked = new Set(['alnassr', 'portugal']);
const disneyLinks = {
  CO: 'https://www.disneyplus.com/es-co', MX: 'https://www.disneyplus.com/es-mx', BR: 'https://www.disneyplus.com/pt-br',
};
const channelUrls = {
  onefootball: 'https://onefootball.com/',
  'fox deportes': 'https://www.foxsports.com/live/fox-deportes',
  'fox sports 2': 'https://www.foxsports.com/live/fs2',
  'fox sports online': 'https://www.foxsports.com/live',
  'sling tv': 'https://www.sling.com/',
};

function channelDetails({ name }, country) {
  const key = normalize(name);
  const type = key.includes('youtube') ? 'youtube' :
    /disney|onefootball|paramount|canal goat|fox one|sling|dazn|\bonline\b/.test(key) ? 'stream' : 'tv';
  const url = key.startsWith('disney') ? disneyLinks[country] :
    key.startsWith('espn') && country === 'CO' ? 'https://www.espn.com.co/programacion' : channelUrls[key];
  return { name, type, url };
}

async function readMarket(country, fetcher, now) {
  const data = await readFotmobPage(fetcher, guidePath(country));
  const dates = data?.fallback?.[`tvguide-groups:${country.toLowerCase()}`];
  if (!dates || Array.isArray(dates) || typeof dates !== 'object') throw new Error('Guía de TV incompleta.');
  const days = Object.keys(dates).filter((key) => /^\d{8}$/.test(key) && Array.isArray(dates[key]));
  if (!days.length) throw new Error('Guía de TV sin fechas.');
  const entries = days.flatMap((date) => dates[date].flatMap((group) => group.matches ?? [])).flatMap((match) => {
    const home = match.home?.name;
    const away = match.away?.name;
    if (![home, away].some((team) => tracked.has(fixtureTeam(team)))) return [];
    const league = normalize(match.leagueName);
    const competition = match.leagueId === 10074 ? 'Supercopa saudí' : leagues.get(league);
    const kickoff = Date.parse(match.utcTime);
    if (!competition || !home || !away || !Number.isFinite(kickoff)) return [];
    const channels = (match.channels ?? []).filter(({ name }) => typeof name === 'string' && name.trim())
      .map((channel) => channelDetails(channel, country));
    return channels.length ? [{ home, away, competition, kickoff, channels }] : [];
  });
  return { entries, days, checkedAt: now };
}

export async function loadBroadcastGuides(previous = {}, now = Date.now(), fetcher = (...args) => fetch(...args)) {
  const results = await Promise.allSettled(markets.map((country) => readMarket(country, fetcher, now)));
  return Object.fromEntries(markets.flatMap((country, index) => {
    const result = results[index];
    if (result.status === 'fulfilled') return [[country, result.value]];
    const known = previous[country];
    return known && now - known.checkedAt < staleGuideLimit ? [[country, known]] : [];
  }));
}

export function withBroadcasts(match, listings = {}) {
  if (!match) return match;
  const entry = calendar.find((row) => sameProviderFixture(row, match));
  const guide = guides.get(normalize(match.competition)) ?? match.watch;
  const countries = {};
  const directories = {};
  const date = Number.isFinite(match.kickoff) ? new Date(match.kickoff).toISOString().slice(0, 10).replaceAll('-', '') : null;
  for (const [country, listing] of Object.entries(listings)) {
    if (listing.days.includes(date)) directories[country] = `https://www.fotmob.com${guidePath(country)}`;
    const result = listing.entries.find((row) => sameProviderFixture(row, match));
    if (result) countries[country] = result.channels;
  }
  return { ...match, broadcast: { countries: { ...countries, ...entry?.countries }, directories, directory: entry?.directory, guide } };
}
