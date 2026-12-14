import { labelName, locales, message, teamName } from './i18n.js';

const pageCopy = {
  es: {
    home: ['Goles de Cristiano Ronaldo | CR7 / 1000', 'Sigue los goles oficiales de Cristiano Ronaldo rumbo a los 1.000, con el marcador en vivo, próximos partidos y el historial de cada gol.'],
    archive: ['Historial de goles de Cristiano Ronaldo | CR7 / 1000', 'Explora los goles oficiales de Cristiano Ronaldo, del primero al más reciente. Busca por rival, equipo, competición o tipo de remate y consulta los videos.'],
    sources: ['Fuentes y metodología del contador | CR7 / 1000', 'Consulta qué goles de Cristiano Ronaldo cuenta el sitio, cómo verifica el archivo y de dónde vienen los marcadores, las convocatorias y los videos.'],
    missing: ['Gol no encontrado | CR7 / 1000', 'El gol solicitado no está disponible. Consulta el historial de goles de Cristiano Ronaldo.'],
    goalTitle: (number, rival) => `Gol #${number} de Cristiano Ronaldo vs. ${rival} | CR7 / 1000`,
    goalDescription: (label, teams, facts, hasVideo) => `${label} de Cristiano Ronaldo en ${teams}, el ${facts}.${hasVideo ? ' Consulta el video del gol.' : ''}`,
    imageAlt: 'Cristiano Ronaldo en un túnel verde, junto al logotipo CR7 / 1000.',
    page: 'Página',
  },
  en: {
    home: ['Cristiano Ronaldo Goals | CR7 / 1000', 'Track Cristiano Ronaldo’s official goals on the road to 1,000, with live scores, upcoming matches and his career goal archive.'],
    archive: ['Cristiano Ronaldo Goal Archive | CR7 / 1000', 'Explore Cristiano Ronaldo’s official goals from first to latest. Search by opponent, team, competition or finish and find the goal videos.'],
    sources: ['Goal Tracker Sources and Methodology | CR7 / 1000', 'See which Cristiano Ronaldo goals count, how the archive is verified and where the scores, squad lists and videos come from.'],
    missing: ['Goal Not Found | CR7 / 1000', 'The requested goal is unavailable. Explore the Cristiano Ronaldo goal archive.'],
    goalTitle: (number, rival) => `Cristiano Ronaldo Goal #${number} vs. ${rival} | CR7 / 1000`,
    goalDescription: (label, teams, facts, hasVideo) => `${label} by Cristiano Ronaldo in ${teams} on ${facts}.${hasVideo ? ' Watch the goal video.' : ''}`,
    imageAlt: 'Cristiano Ronaldo in a green tunnel beside the CR7 / 1000 wordmark.',
    page: 'Page',
  },
  pt: {
    home: ['Golos de Cristiano Ronaldo | CR7 / 1000', 'Acompanha os golos oficiais de Cristiano Ronaldo a caminho dos 1.000, com resultados em direto, próximos jogos e o histórico de cada golo.'],
    archive: ['Histórico de golos de Cristiano Ronaldo | CR7 / 1000', 'Explora os golos oficiais de Cristiano Ronaldo, do primeiro ao mais recente. Pesquisa por adversário, equipa, competição ou remate e vê os vídeos.'],
    sources: ['Fontes e metodologia da contagem | CR7 / 1000', 'Descobre quais os golos de Cristiano Ronaldo contabilizados, como o histórico é verificado e de onde vêm os resultados, convocatórias e vídeos.'],
    missing: ['Golo não encontrado | CR7 / 1000', 'O golo pedido não está disponível. Consulta o histórico de golos de Cristiano Ronaldo.'],
    goalTitle: (number, rival) => `Golo #${number} de Cristiano Ronaldo frente a ${rival} | CR7 / 1000`,
    goalDescription: (label, teams, facts, hasVideo) => `${label} de Cristiano Ronaldo em ${teams}, a ${facts}.${hasVideo ? ' Vê o vídeo do golo.' : ''}`,
    imageAlt: 'Cristiano Ronaldo num túnel verde, ao lado do logótipo CR7 / 1000.',
    page: 'Página',
  },
};

export function goalFacts(goal, lang) {
  const teams = `${teamName(goal.team, lang)} vs. ${teamName(goal.opponent, lang)}`;
  const date = new Intl.DateTimeFormat(locales[lang].tag, {
    dateStyle: 'long', timeZone: 'UTC',
  }).format(new Date(`${goal.date}T12:00:00Z`));
  const facts = [date, goal.minute, labelName(goal.competition, lang), ...goal.tags.map((tag) => labelName(tag, lang))]
    .filter(Boolean).join(' · ');
  return { teams, facts };
}

export function pageMeta(path, lang, { goal, page = 1, missing = false } = {}) {
  const copy = pageCopy[lang];
  if (goal) {
    const { teams, facts } = goalFacts(goal, lang);
    const title = copy.goalTitle(goal.number, teamName(goal.opponent, lang));
    const description = copy.goalDescription(message(lang, 'goalNumber', { number: goal.number }), teams, facts, Boolean(goal.video));
    return { title, description, imageAlt: copy.imageAlt };
  }
  const [title, description] = missing ? copy.missing : path === '/historial' ? copy.archive :
    path === '/fuentes' ? copy.sources : copy.home;
  return {
    title: page > 1 && !missing ? title.replace(' | ', ` · ${copy.page} ${page} | `) : title,
    description,
    imageAlt: copy.imageAlt,
  };
}
