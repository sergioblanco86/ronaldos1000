import { labelName, locales, teamName } from '../public/i18n.js';
import archive from '../data/goals.json' with { type: 'json' };
import details from '../data/goal-details.json' with { type: 'json' };
import enrichment from '../data/goal-enrichment.json' with { type: 'json' };
import liveDetails from '../data/live-goal-details.json' with { type: 'json' };
import lastKnownMatch from '../data/last-match.json' with { type: 'json' };
import verifiedGoal from '../data/verified-goal.json' with { type: 'json' };

const goalsByVideo = Map.groupBy(Object.entries(enrichment), ([, goal]) => goal.video?.youtubeId);
const videoEnds = new Map();
for (const [videoId, goals] of goalsByVideo) {
  if (!videoId || goals.length < 2) continue;
  const starts = Map.groupBy(goals, ([, goal]) => goal.video.start ?? 0);
  const points = [...starts.keys()].sort((a, b) => a - b);
  for (let index = 0; index < points.length - 1; index += 1) {
    const current = starts.get(points[index]);
    if (current.length === 1) videoEnds.set(current[0][0], points[index + 1]);
  }
}
export { lastKnownMatch };
export const milestone = 1000;

function enrichGoal(goal) {
  const extended = enrichment[goal.number];
  const editorial = details[goal.number];
  const knownVideo = editorial?.video ?? goal.video;
  const end = videoEnds.get(String(goal.number));
  const video = end === undefined ? extended?.video ?? knownVideo : { ...extended.video, end };
  return {
    ...extended,
    ...goal,
    ...editorial,
    result: extended?.result ?? goal.result,
    tags: [...new Set([...(extended?.tags ?? []), ...(editorial?.tags ?? goal.tags ?? [])])],
    video,
    ...(extended?.video && knownVideo ? { alternateVideo: knownVideo } : {}),
  };
}

export const archiveGoals = archive.goals.map((goal) => enrichGoal({ ...goal, archiveSource: archive.source }));
export const archiveCut = archiveGoals.at(-1);
export const baseline = enrichGoal(verifiedGoal);
export const attribution = {
  title: 'Lista de goles sénior de Cristiano Ronaldo en Wikipedia',
  url: archive.source,
  license: archive.license,
  count: archiveGoals.length,
  cutoff: archiveCut.date,
};

export function normalize(value) {
  return String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

const labels = {
  'Al-Nassr': 'Al Nassr',
  'Al-Qadsiah': 'Al Qadsiah',
  'Croatia': 'Croacia',
  'Saudi Pro League': 'Liga saudí',
  'Pro League': 'Liga saudí',
  'Primeira Liga': 'Liga portuguesa',
  'AFC Champions League': 'Champions de Asia',
  'AFC Champions League Elite': 'Champions de Asia Élite',
  'AFC Champions League Two': 'Champions de Asia 2',
  'Saudi Super Cup': 'Supercopa saudí',
  "King's Cup": 'Copa del Rey saudí',
  'International friendly': 'Amistoso oficial de selección',
  'UEFA Champions League': 'Champions League',
  'UEFA Nations League': 'Liga de Naciones UEFA',
};

export function label(value) {
  return labels[value] ?? value;
}

export function goalDetail(goal) {
  return {
    ...goal,
    team: label(goal.team),
    opponent: label(goal.opponent),
    competition: label(goal.competition),
  };
}

const isAlShabab = (name) => /^al shabab(?: fc)?(?: riyadh)?$/.test(normalize(name));

export function mergeGoals(providerGoals) {
  const fromVerifiedMatch = (goal) => goal.date === baseline.date && isAlShabab(goal.opponent);
  const overlappingGoals = providerGoals.filter(fromVerifiedMatch);
  const confirmedByProvider = overlappingGoals.find((goal) =>
    [57, 58, 59, 60].includes(Number.parseInt(goal.minute, 10)));
  const additions = providerGoals.filter((goal) => goal.date >= baseline.date &&
    (!fromVerifiedMatch(goal) || (confirmedByProvider && goal !== confirmedByProvider)));

  return [...archiveGoals, baseline, ...additions.map((goal, index) => {
    const editorial = liveDetails.find((entry) => entry.date === goal.date && entry.minute === goal.minute &&
      (entry.fixtureId === goal.fixtureId || normalize(entry.team) === normalize(goal.team) &&
        /^al (fayha|feiha)( fc)?$/.test(normalize(goal.opponent)) &&
        normalize(entry.opponent) === 'al fayha'));
    return { ...goal, ...editorial?.details, number: baseline.number + index + 1 };
  })];
}

export function queryGoals(goals, query) {
  const q = String(query.q ?? '').slice(0, 120).trim();
  const number = /^(?:(?:golo?|goal)\s*)?#?(\d{1,4})$/i.exec(q)?.[1];
  const terms = normalize(q).split(' ').filter(Boolean);
  const couldBeYear = number && Number(number) >= 1900;
  const team = normalize(query.team);
  const competition = normalize(query.competition);
  const type = normalize(query.type);
  const pageSize = 20;

  const filtered = goals.filter((goal) => {
    const local = goalDetail(goal);
    if (team && normalize(local.team) !== team) return false;
    if (competition && normalize(local.competition) !== competition) return false;
    if (type === 'sin clasificar' && goal.tags.length) return false;
    if (type && type !== 'sin clasificar' && !goal.tags.some((tag) => normalize(tag) === type)) return false;
    if (number && !couldBeYear) return goal.number === Number(number);
    if (!terms.length) return true;
    const translated = Object.keys(locales).flatMap((locale) => [
      teamName(local.opponent, locale), labelName(local.competition, locale),
      ...goal.tags.map((tag) => labelName(tag, locale)),
    ]);
    const haystack = normalize([goal.number, goal.date, goal.team, goal.opponent, goal.competition,
      local.team, local.opponent, local.competition, ...goal.tags, ...translated].join(' '));
    return terms.every((term) => haystack.includes(term));
  }).sort((a, b) => query.order === 'asc' ? a.number - b.number : b.number - a.number);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.max(1, Math.min(pages, Math.floor(Number(query.page)) || 1));
  const options = (key) => [...new Set(goals.map((goal) => label(goal[key])))].sort((a, b) => a.localeCompare(b, 'es'));
  return {
    goals: filtered.slice((page - 1) * pageSize, page * pageSize).map(goalDetail),
    total: filtered.length,
    page, pages,
    filters: {
      teams: options('team'),
      competitions: options('competition'),
      types: [...new Set(goals.flatMap((goal) => goal.tags))].sort((a, b) => a.localeCompare(b, 'es')),
    },
  };
}
