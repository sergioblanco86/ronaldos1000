import { goalCopy, locales, message } from '../public/i18n.js';
import { goalFacts, pageMeta } from '../public/page-meta.js';
import { socialProgress } from './social-progress.js';

const siteName = 'CR7 / 1000';
const origin = 'https://ronaldos1000.com';
const primaryHost = new URL(origin).hostname;
const previousHosts = new Set(['cr7.cuadriva.workers.dev', `www.${primaryHost}`]);
const languages = Object.keys(locales);
const defaultSocialImage = `${origin}/assets/social-card.jpg`;
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));

export function canonicalRedirect(url) {
  if (!previousHosts.has(url.hostname) && !(url.hostname === primaryHost && url.protocol === 'http:')) return null;
  const destination = new URL(origin);
  destination.pathname = url.pathname === '/index.html' ? '/' : url.pathname;
  destination.search = url.search;
  return destination;
}

function pageUrl(path, lang, { goal, page = 1 } = {}) {
  const url = new URL(path, origin);
  if (goal) url.searchParams.set('gol', goal.number);
  else if (page > 1) url.searchParams.set('pagina', page);
  if (lang !== 'es') url.searchParams.set('lang', lang);
  return url;
}

export function robots() {
  return `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`;
}

export function sitemap(goals) {
  const urls = ['/','/historial','/fuentes'].flatMap((path) => languages.map((lang) => pageUrl(path, lang)));
  for (const goal of goals) {
    if (goal.provisional) continue;
    for (const lang of languages) urls.push(pageUrl('/historial', lang, { goal }));
  }
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((url) => `  <url><loc>${escapeHtml(url)}</loc></url>`).join('\n') + '\n</urlset>\n';
}

function serialize(value) {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}

export function seoHead(path, lang, context) {
  const { noindex, goal } = context;
  const { title, description, imageAlt } = pageMeta(path, lang, context);
  const progress = path === '/' && context.progress ?
    socialProgress(context.progress.count, context.progress.milestone, lang) : null;
  const socialTitle = progress?.title ?? title;
  const socialDescription = progress?.description ?? description;
  const socialImage = progress ? origin + progress.path : defaultSocialImage;
  const socialImageAlt = progress ? `${socialTitle} · ${socialDescription}` : imageAlt;
  const canonical = escapeHtml(pageUrl(path, lang, context));
  const ogLocale = (language) => locales[language].tag.replace('-', '_');
  const properties = {
    'og:type': 'website',
    'og:site_name': siteName,
    'og:title': socialTitle,
    'og:description': socialDescription,
    'og:url': pageUrl(path, lang, context),
    'og:locale': ogLocale(lang),
    'og:image': socialImage,
    'og:image:type': progress ? 'image/png' : 'image/jpeg',
    'og:image:width': 1200,
    'og:image:height': 630,
    'og:image:alt': socialImageAlt,
  };
  const names = {
    description,
    robots: noindex ? 'noindex,follow' : 'max-image-preview:large',
    'twitter:card': 'summary_large_image',
    'twitter:title': socialTitle,
    'twitter:description': socialDescription,
    'twitter:image': socialImage,
    'twitter:image:alt': socialImageAlt,
  };
  const alternates = noindex ? '' : [...languages, 'x-default'].map((language) =>
    `<link rel="alternate" hreflang="${language}" href="${escapeHtml(pageUrl(path, language === 'x-default' ? 'es' : language, context))}">`,
  ).join('\n  ');
  const structured = noindex ? '' : `<script type="application/ld+json">${serialize(path === '/' ? {
    '@context': 'https://schema.org', '@type': 'WebSite', name: siteName, alternateName: 'CR7 1000',
    url: `${origin}/`, inLanguage: languages,
  } : {
    '@context': 'https://schema.org', '@type': goal ? 'WebPage' : path === '/historial' ? 'CollectionPage' : 'AboutPage',
    name: title, description, url: pageUrl(path, lang, context).href, inLanguage: lang,
    isPartOf: { '@type': 'WebSite', name: siteName, url: `${origin}/` },
  })}</script>`;
  return [
    `<title>${escapeHtml(title)}</title>`,
    `<link rel="canonical" href="${canonical}">`,
    ...Object.entries(names).map(([key, value]) => `<meta name="${key}" content="${escapeHtml(value)}">`),
    ...Object.entries(properties).map(([key, value]) => `<meta property="${key}" content="${escapeHtml(value)}">`),
    ...languages.filter((language) => language !== lang).map((language) =>
      `<meta property="og:locale:alternate" content="${ogLocale(language)}">`),
    alternates, structured,
  ].filter(Boolean).join('\n  ');
}

export function pageSummary(path, lang, context, initial) {
  const { state, archive } = initial;
  const { goal, missing, page } = context;
  const t = (key, values) => message(lang, key, values);
  const { title, description } = pageMeta(path, lang, context);
  const local = (path, options) => {
    const url = pageUrl(path, lang, options);
    return escapeHtml(url.pathname + url.search);
  };
  const goalLabel = (goal) => t('goalNumber', { number: goal.number });
  const matchList = (goals) => `<ol>${goals.map((goal) => {
    const { teams } = goalFacts(goal, lang);
    return `<li><a href="${local('/historial', { goal })}">${escapeHtml(`${goalLabel(goal)} · ${teams}`)}</a></li>`;
  }).join('')}</ol>`;
  const archiveLink = `<a href="${local('/historial')}">${t('openArchive')}</a>`;
  const heading = (name) => `<h1>${escapeHtml(name)}</h1><p>${escapeHtml(description)}</p>`;
  if (missing) return `<article class="page-heading">${heading(title.split(' | ')[0])}<p>${archiveLink}</p></article>`;
  if (goal) {
    const detail = goalCopy(goal, 'description', lang);
    const video = goal.video?.url;
    const videoLink = video?.startsWith('https://') ? `<p><a href="${escapeHtml(video)}">${t('original')}</a></p>` : '';
    return `<article class="page-heading">${heading(title.split(' | ')[0])}${detail ? `<p>${escapeHtml(detail)}</p>` : ''}${videoLink}
      <p>${archiveLink}</p><h2>${t('goalHistory')}</h2>${matchList(archive.results.goals)}</article>`;
  }
  if (path === '/historial') {
    return `<section class="page-heading">${heading(t('goalHistory'))}${matchList(archive.results.goals)}
      <p>${page > 1 ? `<a href="${local(path, { page: page - 1 })}">${t('previous')}</a> ` : ''}
      ${page < archive.results.pages ? `<a href="${local(path, { page: page + 1 })}">${t('next')}</a>` : ''}</p></section>`;
  }
  if (path === '/fuentes') {
    return `<article class="page-heading">${heading(t('sources'))}<h2>${t('whatCounts')}</h2><p>${t('rules')}</p>
      <h2>${t('upcomingMatches')}</h2><p>${t('calendarRules')}</p></article>`;
  }
  return `<section class="page-heading">${heading(title.split(' | ')[0])}<p>${escapeHtml(t('progress', { number: state.milestone.toLocaleString(locales[lang].tag) }))} · ${state.count} / ${state.milestone}</p>
    <h2>${t('recentGoals')}</h2>${matchList(state.recentGoals)}<p>${archiveLink}</p></section>`;
}
