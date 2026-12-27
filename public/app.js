import { eventCopy, goalCopy, labelName, language, locales, message, teamName } from './i18n.js';
import { animateChange, installMotion, positionInitialAnchor, scrollToContent, watchReveals } from './motion.js';
import { pageMeta } from './page-meta.js';

const main = document.querySelector('main');
const matchNav = document.querySelector('#match-nav');
const matchNavLabel = matchNav.querySelector('span');
const matchNavStatus = document.querySelector('#match-nav-status');
const view = location.pathname;
const params = new URLSearchParams(location.search);
const lang = language(params.get('lang'));
const locale = locales[lang].tag;
const t = (key, values) => message(lang, key, values);
const shotName = (value) => labelName(value, lang);
const opponentName = (value) => teamName(value, lang);
const countryNames = new Intl.DisplayNames([locale], { type: 'region' });
let selectedWatchCountry;

try { selectedWatchCountry = localStorage.getItem('broadcast-country'); } catch {}


function pageUrl(path, selectedLanguage = lang) {
  const url = new URL(path, location.origin);
  if (selectedLanguage === 'es') url.searchParams.delete('lang');
  else url.searchParams.set('lang', selectedLanguage);
  return url.pathname + url.search + url.hash;
}

function translateShell() {
  document.documentElement.lang = locale;
  for (const element of document.querySelectorAll('[data-copy]')) element.textContent = t(element.dataset.copy);
  for (const element of document.querySelectorAll('[data-copy-label]')) element.setAttribute('aria-label', t(element.dataset.copyLabel));
  for (const link of document.querySelectorAll('.site-header a[href], .site-footer a[href]')) link.href = pageUrl(link.href);
  const menu = document.querySelector('#language-menu');
  const trigger = menu.querySelector('summary');
  trigger.setAttribute('aria-label', `${t('language')}: ${locales[lang].name}`);
  document.querySelector('#current-language').textContent = lang.toUpperCase();

  const makeLanguageOptions = (compact) => Object.entries(locales).map(([key, entry]) => {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = pageUrl(location.href, key);
    link.hreflang = entry.tag;
    link.lang = entry.tag;
    link.textContent = compact ? key.toUpperCase() : entry.name;
    if (compact) link.setAttribute('aria-label', entry.name);
    if (lang === key) link.setAttribute('aria-current', 'true');
    item.append(link);
    return item;
  });
  const options = document.querySelector('#language-options');
  options.replaceChildren(...makeLanguageOptions(false));
  document.querySelector('#mobile-language-options')?.replaceChildren(...makeLanguageOptions(true));
  menu.addEventListener('toggle', () => {
    if (!menu.open) return;
    for (const link of options.querySelectorAll('a')) link.href = pageUrl(location.href, language(link.lang.slice(0, 2)));
  });
  document.addEventListener('click', (event) => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
  menu.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.open) {
      menu.open = false;
      event.stopPropagation();
      trigger.focus();
    }
  });
}

translateShell();

function installMobileMenu() {
  const trigger = document.querySelector('#menu-toggle');
  if (!trigger) return;
  const panel = document.querySelector('#header-navigation');
  const languageMenu = panel.querySelector('#language-menu');
  const isOpen = () => trigger.getAttribute('aria-expanded') === 'true';
  const close = () => {
    trigger.setAttribute('aria-expanded', 'false');
    languageMenu.open = false;
  };
  trigger.addEventListener('click', () => {
    if (isOpen()) close();
    else {
      for (const link of panel.querySelectorAll('#mobile-language-options a')) {
        link.href = pageUrl(location.href, language(link.lang.slice(0, 2)));
      }
      trigger.setAttribute('aria-expanded', 'true');
    }
  });
  trigger.parentElement.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !isOpen() || event.defaultPrevented) return;
    close();
    trigger.focus();
  });
  document.addEventListener('click', (event) => {
    if (!isOpen() || trigger.contains(event.target)) return;
    if (!panel.contains(event.target) || event.target.closest('a[href]')) close();
  });
  matchMedia('(max-width: 700px)').addEventListener('change', close);
}

installMobileMenu();
if (view === '/') {
  document.body.classList.add('home-view');
  matchNav.href = '#partido';
  document.querySelector('#schedule-nav').href = '#proximos';
}
installMotion();

const dateFormat = new Intl.DateTimeFormat(locale, {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});
const timeFormat = new Intl.DateTimeFormat(locale, {
  dateStyle: 'medium', timeStyle: 'short',
});
const fixtureDateFormat = new Intl.DateTimeFormat(locale, {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
});
const fixtureTimeFormat = new Intl.DateTimeFormat(locale, {
  hour: 'numeric', minute: '2-digit',
});
const numberFormat = new Intl.NumberFormat(locale, { useGrouping: 'always' });
const formatDate = (date) => date ? dateFormat.format(new Date(date + 'T00:00:00Z')) : '';
const formatTime = (instant) => instant ? timeFormat.format(new Date(instant)) : '';

for (const link of document.querySelectorAll('[data-view]')) {
  if (link.dataset.view === view) link.setAttribute('aria-current', 'page');
}

function escape(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

function linkTo(url, title, className = '') {
  let href;
  try {
    const target = new URL(url);
    if (target.protocol === 'https:') href = target.href;
  } catch {
    return '';
  }
  return href ? `<a href="${escape(href)}" target="_blank" rel="noopener noreferrer" class="${className}">${escape(title)}</a>` : '';
}

function info(parts) {
  return parts.filter(Boolean).map(escape).join(' <span aria-hidden="true">·</span> ');
}

function goalScore(goal) {
  return `${escape(opponentName(goal.team))} ${escape(goal.result || goal.score || 'vs')} ${escape(opponentName(goal.opponent))}`;
}

function goalUrl(goal) {
  return escape(pageUrl(`/historial?gol=${goal.number}`));
}

function tags(goal) {
  return goal.tags.map((tag) => `<span class="tag">${escape(shotName(tag))}</span>`).join('');
}

function meter(state) {
  const value = Math.min(state.count, state.milestone);
  return `<progress class="goal-progress" aria-label="${t('progress', { number: numberFormat.format(state.milestone) })}" value="${value}" max="${state.milestone}">${Math.round(100 * value / state.milestone)}%</progress>`;
}

function remaining(state) {
  const left = Math.max(0, state.milestone - state.count);
  if (!left) return t('achieved');
  return left === 1 ? t('remainingOne') : t('remainingMany', { number: numberFormat.format(left) });
}

function statusText(state) {
  if (state.liveMatch && state.health === 'connected') {
    return ['live', t(state.liveMatch.status === 'HT' ? 'halfTime' : 'inProgress')];
  }
  if (state.liveMatch || state.health === 'degraded') return ['warn', t('delayed')];
  if (state.health === 'connecting') return ['neutral', t('connecting')];
  if (state.observation) return ['neutral', t('observed')];
  if (state.health === 'archive') return ['neutral', t('archiveMode')];
  return ['neutral', t('noMatch')];
}

function updateMatchNav(state, statusOverride) {
  const live = state.liveMatch && (state.demo || state.health === 'connected') && !state.stale;
  const warning = (state.liveMatch && !live) || state.pendingMatch;
  const label = t(live ? 'liveNav' : state.liveMatch || state.pendingMatch ? 'match' : 'lastMatch');
  const status = statusOverride ?? (state.demo ? t('matchDemo') : warning ? t('delayed') : '');
  matchNav.dataset.tone = live ? 'live' : warning ? 'warn' : '';
  if (matchNavLabel.textContent !== label) matchNavLabel.textContent = label;
  if (matchNavStatus.textContent !== status) matchNavStatus.textContent = status;
}

function latestCard(goal, demo = false) {
  const caption = info([formatDate(goal.date), goal.minute, shotName(goal.tags[0]), goal.result ? null : goal.score ? t('scoreAtGoal') : null]);
  return `<article class="latest">
    <p class="label">${goal.provisional ? t('lastReported') : t('lastConfirmed')}</p>
    <div class="latest-body">
      <strong class="goal-number">#${goal.number}</strong>
      <div class="latest-copy"><h2>${goalScore(goal)}</h2><p class="muted">${caption}</p></div>
      ${demo ? '' : `<a href="${goalUrl(goal)}" class="button">${goal.video ? t('goalAndVideo') : t('goalDetails')}</a>`}
    </div>
  </article>`;
}

function table(goals, { current = 0, inArchive = false } = {}) {
  return `<div class="table-wrap">
    <table class="goals-table">
      <thead><tr><th scope="col">${t('goal')}</th><th scope="col">${t('match')}</th><th scope="col" class="date-cell">${t('date')}</th><th scope="col" class="shot-cell">${t('shot')}</th></tr></thead>
      <tbody>${goals.map((goal) => `<tr ${goal.number === current ? 'class="selected"' : ''} data-goal-row="${goal.number}">
        <th scope="row"><a href="${goalUrl(goal)}" ${inArchive ? `data-goal="${goal.number}"` : ''} ${goal.number === current ? 'aria-current="true"' : ''}>#${goal.number}</a></th>
        <td><a href="${goalUrl(goal)}" class="match-link" ${inArchive ? `data-goal="${goal.number}"` : ''}>${goalScore(goal)}</a>
          <span class="mobile-meta">${info([formatDate(goal.date), ...goal.tags.map(shotName)])}</span></td>
        <td class="date-cell muted">${escape(formatDate(goal.date))}</td>
        <td class="shot-cell muted">${info(goal.tags.map(shotName)) || '—'}</td>
      </tr>`).join('')}</tbody>
    </table>
  </div>`;
}

function homeUrl({ demo = '', anchor = '' } = {}) {
  const query = new URLSearchParams();
  if (demo) query.set('demo', demo);
  return escape(pageUrl(`/${query.size ? `?${query}` : ''}${anchor ? `#${anchor}` : ''}`));
}

const rendered = new WeakMap();
function updateSection(node, html) {
  if (rendered.get(node) === html) return;
  node.innerHTML = html;
  rendered.set(node, html);
}

function startHome() {
  main.innerHTML = `<section class="stadium" aria-labelledby="home-title">
    <div class="stadium-world" aria-hidden="true"><canvas></canvas><div class="world-fallback"></div></div>
    <div class="stadium-athlete" aria-hidden="true"><img src="/assets/ronaldo-home.webp" alt="" fetchpriority="high"></div>
    <div class="stadium-shade" aria-hidden="true"></div>
    <div class="stadium-content wrap">
      <div class="stadium-copy">
        <h1 id="home-title">${t('toward')}</h1>
        <p class="stadium-name">Cristiano Ronaldo</p>
        <div class="stadium-tally" aria-live="polite"></div>
        <div class="stadium-meter"></div>
      </div>
      <div class="stadium-match-slot"></div>
    </div>
    <div class="stadium-footer wrap">
      <div class="stadium-latest"></div>
      <a class="stadium-scroll" href="#goles"><span>${t('recentGoals')}</span><span class="down-icon" aria-hidden="true"></span></a>
    </div>
  </section>
  <div class="wrap home-content">
    <section class="match-section" id="partido" aria-labelledby="partido-title" data-anchor tabindex="-1"><div class="match-section-content" data-reveal></div></section>
    <div class="match-widget-slot"></div>
    <section class="upcoming-section" id="proximos" aria-labelledby="upcoming-title" data-anchor tabindex="-1" data-reveal>
      <div class="section-heading upcoming-heading"><h2 id="upcoming-title">${t('upcomingMatches')}</h2><p class="muted mono">${t('localTime')}</p></div>
      <div class="upcoming-content"></div>
    </section>
    <section class="home-archive" id="goles" aria-labelledby="history-teaser" data-anchor tabindex="-1">
      <div class="section-heading" data-reveal><h2 id="history-teaser">${t('recentGoals')}</h2><a href="${pageUrl('/historial')}" class="button outline">${t('openArchive')}</a></div>
      <div class="home-goal-list" data-reveal="secondary"></div>
    </section>
  </div>`;
  const element = main.querySelector('.stadium');
  if ('WebGL2RenderingContext' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    void import('/assets/home-scene.js').then(({ mountStadium }) => mountStadium(element)).catch(() => {});
  }
}

function heroMatch(state) {
  const match = state.liveMatch ?? state.pendingMatch;
  if (!match) return '';
  const [tone, label] = state.demo ? ['live', t('liveDemo')] :
    state.liveMatch ? statusText(state) : ['warn', t('matchStatusPending')];
  const score = match.homeGoals == null || match.awayGoals == null ? 'vs' : `${match.homeGoals}–${match.awayGoals}`;
  const ronaldo = match.events?.find((event) => event.ronaldo && !event.pending && /^Gol(?! anulado)/.test(event.title));
  const event = match.ronaldoReview ? t('possibleVar') :
    ronaldo ? `${t('ronaldoGoal')} · ${ronaldo.minute ?? ''}` : '';
  return `<aside class="stadium-match" aria-label="${escape(label)}" aria-live="polite">
    <div class="stadium-match-status"><span class="match-live-label" data-tone="${tone}">${escape(label)}</span><span class="mono">${escape(match.minute)}</span></div>
    <div class="stadium-teams"><span>${escape(opponentName(match.home))}</span><strong>${escape(score)}</strong><span>${escape(opponentName(match.away))}</span></div>
    ${state.demo ? '' : `<p class="stadium-event${match.ronaldoListed ? '' : ' squad-neutral'}">${lineupLabel(match)}</p>`}
    ${event ? `<p class="stadium-event ${match.ronaldoReview ? 'in-review' : ''}">${escape(event)}</p>` : ''}
    <div class="stadium-match-actions"><a href="#partido">${t('timeline')}</a>
      ${match.broadcast ? `<a href="#ver-partido" class="stadium-watch">${t('watch')}</a>` : ''}
      ${state.demo ? `<a href="${homeUrl({ demo: state.demo === 'confirmado' ? 'revision' : 'confirmado' })}">${state.demo === 'confirmado' ? t('reset') : t('confirm')}</a>` : ''}
    </div>
  </aside>`;
}

function renderHome(state) {
  const firstRender = !main.querySelector('.stadium');
  if (firstRender) startHome();
  const stadium = main.querySelector('.stadium');
  const tally = stadium.querySelector('.stadium-tally');
  const previousCount = tally.querySelector('strong')?.textContent;
  const liveSlot = stadium.querySelector('.stadium-match-slot');
  const previousScore = liveSlot.querySelector('.stadium-teams strong')?.textContent;
  stadium.classList.toggle('has-live', Boolean(state.liveMatch || state.pendingMatch));
  stadium.classList.toggle('milestone', state.count >= state.milestone);
  document.querySelector('#home-title').textContent = state.count >= state.milestone ? t('reached') : t('toward');
  updateSection(tally, `<strong>${numberFormat.format(state.count)}</strong>
    <span aria-hidden="true">/ ${numberFormat.format(state.milestone)}</span><span class="sr-only">${t('target', { number: numberFormat.format(state.milestone) })}</span>`);
  const percent = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(Math.min(100, state.count / state.milestone * 100));
  updateSection(main.querySelector('.stadium-meter'), `${meter(state)}
    <div class="meter-foot"><strong>${remaining(state)}</strong><span>${percent} %</span></div>`);
  updateSection(liveSlot, heroMatch(state));
  const score = liveSlot.querySelector('.stadium-teams strong');
  if (!firstRender && score && previousScore !== score.textContent) animateChange(score);
  const count = tally.querySelector('strong');
  if (previousCount && previousCount !== count.textContent) animateChange(count);

  const goal = state.latestGoal;
  const dot = '<span aria-hidden="true">·</span>';
  const goalMeta = `<span>#${goal.number}</span>${dot}<span class="goal-opponent">${escape(opponentName(goal.opponent))}</span>${goal.minute ? `${dot}<span>${escape(goal.minute)}</span>` : ''}`;
  updateSection(main.querySelector('.stadium-latest'), state.demo && goal.provisional
    ? `<span class="stadium-goal-link"><span class="label">${t('simulatedGoal')}</span><strong class="stadium-goal-meta">${goalMeta}</strong></span>`
    : `<a class="stadium-goal-link" href="${goalUrl(goal)}"><span class="label">${goal.provisional ? t('lastReported') : t('lastGoal')}</span><strong class="stadium-goal-meta">${goalMeta}</strong><span class="arrow-icon" aria-hidden="true"></span></a>`);
  renderMatchSection(state);
  renderUpcoming(state.upcomingMatches ?? [], state.country);
  updateSection(main.querySelector('.home-goal-list'), `${latestCard(state.latestGoal, Boolean(state.demo))}${table(state.recentGoals)}`);
  if (firstRender) {
    positionInitialAnchor();
    watchReveals(main);
  }
}

function lineupLabel({ ronaldoListed, ronaldoRole }) {
  return t(ronaldoRole === 'starter' ? 'ronaldoStarter' : ronaldoRole === 'bench' ? 'ronaldoBench' :
    ronaldoRole === 'out' ? 'ronaldoOut' : ronaldoListed ? 'ronaldoListed' : 'lineupPending');
}

function scoreBox(match, state) {
  const isObservation = match.status === 'OBS';
  const isFinal = ['FT', 'AET', 'PEN'].includes(match.status);
  const active = !isObservation && !isFinal && match.status !== 'NS';
  const pill = state.demo ? t('live') : isObservation ? t('snapshot') : isFinal ? t('fullTime') :
    active ? statusText(state)[1] : state.pendingMatch ? t('matchStatusPending') : t('nextMatch');
  const score = match.homeGoals == null || match.awayGoals == null ? 'vs' : `${match.homeGoals}–${match.awayGoals}`;
  const lastGoal = state.latestGoal;
  const matchesScorer = state.demo
    ? state.demo === 'confirmado'
    : Boolean((match.id && lastGoal.fixtureId === match.id) ||
      (lastGoal.date === match.date && [match.home, match.away].includes(lastGoal.opponent)));
  const message = match.ronaldoReview ? t('possible') :
    matchesScorer ? t('goalByNumber', { number: lastGoal.number }) : '';
  const subtext = match.ronaldoReview ? t('pending') :
    matchesScorer ? info([lastGoal.minute, lastGoal.provisional ? t('provider') : t('confirmed')]) : '';
  return `<section class="match-board" aria-label="${t('scoreboard')}">
    <div class="match-main">
      <div class="match-top"><div class="match-state"><span class="status-chip ${active && state.health !== 'degraded' ? 'active' : ''}">${escape(pill)}</span>
        <span class="mono">${escape(match.minute ?? (match.kickoff && match.status === 'NS' ? formatTime(match.kickoff) : ''))}</span></div>
        <span class="match-competition">${escape(labelName(match.competition, lang))}</span></div>
      <div class="teams"><strong>${escape(opponentName(match.home))}</strong><span class="match-numeral">${escape(score)}</span><strong>${escape(opponentName(match.away))}</strong></div>
      ${state.demo ? '' : venueLine(match)}
      ${!state.demo && (!isFinal || match.ronaldoRole || match.ronaldoListed) ? `<p class="match-note">${lineupLabel(match)}</p>` : ''}
      ${state.demo ? '' : broadcastPanel(match, state.country, 'ver-partido')}
      ${match.homePenalties != null && match.awayPenalties != null ? `<p class="shootout">${t('penalties')} ${match.homePenalties}–${match.awayPenalties}</p>` : ''}
      ${message ? `<div class="match-event ${match.ronaldoReview ? 'review' : ''}"><strong>${escape(message)}</strong><p>${subtext}</p></div>` : ''}
      ${isObservation ? `<p class="match-note">${t('inPlaySnapshot')}</p>` : ''}
      <div class="match-links">${linkTo(match.source, isObservation ? t('openLive') : t('scoreSource'), 'external-light')}</div>
    </div>
  </section>`;
}

function resultWidget(match) {
  if (!/^https:\/\/widgets\.sofascore\.com\/en\/embed\/liveResult\?id=\d+&widgetTheme=light$/.test(match.widget ?? '')) return '';
  return `<section class="result-widget" aria-label="${t('widget')}">
    <h2>${t('widget')}</h2>
    <iframe src="${escape(match.widget)}" title="${t('widget')}" loading="lazy"></iframe>
    ${linkTo(match.source, t('openSofa'), 'text-link')}
  </section>`;
}

function renderMatchSection(state) {
  const match = state.liveMatch ?? state.pendingMatch ?? state.observation ?? state.lastMatch;
  const title = state.liveMatch ? t('inProgress') : state.pendingMatch || state.observation ? t('followMatch') : t('lastMatch');
  const entries = match.events?.length ? match.events.map((event) => `<li class="${event.pending ? 'event-review' : event.ronaldo ? 'event-ronaldo' : ''}">
    <span class="mono">${escape(event.minute ?? '—')}</span><strong>${escape(eventCopy(event.title, lang))}</strong><span class="muted">${escape(eventCopy(event.player, lang))}</span></li>`).join('') : '';
  const demoLink = state.demo === 'confirmado' ? ['revision', t('resetDemo')] : ['confirmado', t('confirmDemo')];
  updateSection(main.querySelector('.match-section-content'), `<div class="section-heading">
    <h2 id="partido-title">${title}</h2>
    ${state.demo ? `<a href="${homeUrl({ anchor: 'partido' })}" class="button outline">${t('exitDemo')}</a>` : ''}
    </div>
    ${state.demo ? `<div class="demo-bar"><span class="label">${t('matchDemo')}</span><a href="${homeUrl({ demo: demoLink[0], anchor: 'partido' })}" class="text-link">${demoLink[1]}</a></div>` : ''}
    <div class="home-match-grid">
      ${scoreBox(match, state)}
      <section class="timeline" aria-labelledby="timeline-title"><h2 id="timeline-title">${t('timeline')}</h2>
        ${entries ? `<ol>${entries}</ol>` : `<p class="muted">${t('noEvents')}</p>`}
      </section>
    </div>`);
  const widget = resultWidget(match);
  updateSection(main.querySelector('.match-widget-slot'), widget
    ? `<details class="home-match-widget"><summary>${t('viewSofa')}</summary>${widget}</details>` : '');
}

const matchIcons = {
  stadium: 'M3 9v7c0 2 4 4 9 4s9-2 9-4V9m-18 0c0-2 4-4 9-4s9 2 9 4-4 4-9 4-9-2-9-4Zm5 4v6m8-6v6',
  pin: 'M12 21s7-5.3 7-11a7 7 0 1 0-14 0c0 5.7 7 11 7 11Zm0-11h.01',
  signal: 'M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14M8 8a6 6 0 0 0 0 8m8-8a6 6 0 0 1 0 8m-4-4h.01',
  video: 'M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Zm7 2 5 3-5 3Z',
  tv: 'M3 5h18v12H3Zm5 16h8',
  down: 'm6 9 6 6 6-6',
  external: 'M6 18 18 6m-9 0h9v9',
  guide: 'M4 5h16v14H4Zm4 5h8m-8 4h5',
  close: 'm6 6 12 12M18 6 6 18',
  check: 'm5 12 4 4L19 6',
};

function matchIcon(name) {
  return `<svg class="match-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none"
    stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${matchIcons[name]}"/></svg>`;
}

function venueLine({ venue }) {
  const name = venue?.names?.[lang] ?? venue?.name ?? t('venuePending');
  const city = venue?.city === 'Riyadh' && lang === 'es' ? 'Riad' : venue?.city;
  const countryCode = venue?.country;
  const country = /^[A-Z]{2}$/.test(countryCode ?? '') ? countryNames.of(countryCode) : countryCode;
  const place = [city, country && city !== country ? country : null].filter(Boolean).join(', ');
  return `<div class="match-venue">
    <span class="venue-name">${matchIcon('stadium')}<span>${escape(name)}</span></span>
    ${place ? `<span class="venue-place">${matchIcon('pin')}<span>${escape(place)}</span></span>` : ''}
  </div>`;
}

const watchLabel = (country) => country ? countryNames.of(country) : t('watchOtherCountry');

function broadcastPanel(match, detectedCountry, id = '') {
  if (!match.broadcast) return '';
  const { countries, directories = {}, directory, guide } = match.broadcast;
  const hasListings = Object.keys(countries).length > 0;
  const markets = [...new Set([...Object.keys(countries), ...Object.keys(directories)])]
    .sort((a, b) => watchLabel(a).localeCompare(watchLabel(b), locale));
  const region = selectedWatchCountry ?? detectedCountry;
  const selected = markets.includes(region) ? region : '';
  const entries = (market) => {
    const stations = countries[market] ?? [];
    if (!stations.length) {
      const message = directories[market] ? 'watchUnlisted' : 'watchUnconfirmed';
      return `<p class="broadcast-empty">${t(message)}</p>`;
    }
    return `<ul class="broadcast-list">${stations.map(({ name, url, type }) => {
      const destination = url?.startsWith('https://') ? url : null;
      const category = type === 'youtube' ? 'YouTube' : t(type === 'tv' ? 'broadcastTv' : 'broadcastStream');
      const details = `<span class="broadcast-symbol">${matchIcon(type === 'tv' ? 'tv' : 'video')}</span>
        <span class="broadcast-station"><strong>${escape(name)}</strong><span>${escape(category)}</span></span>`;
      return `<li>${destination ? `<a class="broadcast-link" href="${escape(destination)}" target="_blank" rel="noopener noreferrer">
        ${details}<span class="broadcast-action">${t('watchAction')}${matchIcon('external')}</span>
      </a>` : `<div class="broadcast-link">${details}</div>`}</li>`;
    }).join('')}</ul>`;
  };
  const guideLinks = (market) => {
    const links = [linkTo(guide, t('watchGuide'), 'broadcast-guide'),
      linkTo(directory ?? directories[market], t('watchDirectory'), 'broadcast-guide')].filter(Boolean);
    return links.length ? `<div class="broadcast-guides">${matchIcon('guide')}${links.join('')}</div>` : '';
  };
  const key = [match.home, match.away, match.kickoff].join('|');
  return `<div ${id ? `id="${id}" tabindex="-1"` : ''} class="broadcast-panel${hasListings ? '' : ' broadcast-pending'}" data-watch-panel="${escape(key)}">
    ${hasListings ? `<div class="broadcast-heading"><span>${matchIcon('signal')}${t('watch')}</span>
      <button type="button" class="broadcast-country" data-watch-country="${selected}" aria-haspopup="dialog">
        <span class="sr-only">${t('watchCountry')} </span><span data-watch-label>${escape(watchLabel(selected))}</span>${matchIcon('down')}
      </button></div>` : ''}
    ${hasListings ? [...markets, ''].map((market) => `<div data-watch-market="${market}"${market === selected ? '' : ' hidden'}>${entries(market)}${guideLinks(market)}</div>`).join('') :
      entries(selected) + guideLinks(selected)}
  </div>`;
}

let countryDialog;
let countryOpener;

function openWatchCountry(opener) {
  const panel = opener.closest('[data-watch-panel]');
  const markets = [...panel.querySelectorAll('[data-watch-market]')].map(({ dataset }) => dataset.watchMarket);
  const selected = opener.dataset.watchCountry;
  if (!countryDialog) {
    countryDialog = document.createElement('dialog');
    countryDialog.className = 'broadcast-dialog';
    countryDialog.setAttribute('aria-labelledby', 'broadcast-country-title');
    document.body.append(countryDialog);
    countryDialog.addEventListener('close', () => {
      const panels = [...main.querySelectorAll('[data-watch-panel]')];
      panels.find((item) => item.dataset.watchPanel === countryOpener)?.querySelector('[data-watch-country]')?.focus();
    });
    countryDialog.addEventListener('click', (event) => {
      if (event.target === countryDialog || event.target.closest('[data-watch-close]')) {
        countryDialog.close();
        return;
      }
      const option = event.target.closest('[data-watch-choice]');
      if (!option) return;
      selectedWatchCountry = option.dataset.watchChoice;
      try { localStorage.setItem('broadcast-country', selectedWatchCountry); } catch {}
      for (const picker of main.querySelectorAll('[data-watch-country]')) {
        const options = [...picker.closest('[data-watch-panel]').querySelectorAll('[data-watch-market]')];
        const active = options.some((market) => market.dataset.watchMarket === selectedWatchCountry) ? selectedWatchCountry : '';
        picker.dataset.watchCountry = active;
        picker.querySelector('[data-watch-label]').textContent = watchLabel(active);
        for (const market of options) market.hidden = market.dataset.watchMarket !== active;
      }
      countryDialog.close();
    });
  }
  countryOpener = panel.dataset.watchPanel;
  countryDialog.innerHTML = `<div class="broadcast-dialog-inner">
    <div class="broadcast-dialog-header"><h2 id="broadcast-country-title">${t('watchCountry')}</h2>
      <button type="button" data-watch-close aria-label="${escape(t('watchClose'))}">${matchIcon('close')}</button></div>
    <ul>${markets.map((market) => `<li><button type="button" data-watch-choice="${market}" ${market === selected ? 'aria-current="true" autofocus' : ''}>
      ${escape(watchLabel(market))}${market === selected ? matchIcon('check') : ''}
    </button></li>`).join('')}</ul>
  </div>`;
  countryDialog.showModal();
}

main.addEventListener('click', (event) => {
  const opener = event.target.closest('[data-watch-country]');
  if (opener) openWatchCountry(opener);
});

function renderUpcoming(matches, country) {
  const cards = matches.map((match) => {
    const { home, away, competition, kickoff, ronaldoListed, source } = match;
    const date = new Date(kickoff);
    return `<li class="fixture-card">
      <div class="fixture-main">
        <p class="label">${escape(shotName(competition))}</p>
        <time class="fixture-time mono" datetime="${date.toISOString()}">${info([fixtureDateFormat.format(date), fixtureTimeFormat.format(date)])}</time>
        <h3>${escape(opponentName(home))} <span>vs.</span> ${escape(opponentName(away))}</h3>
        ${venueLine(match)}
      </div>
      <div class="fixture-footer">
        <span class="fixture-status${ronaldoListed ? ' is-listed' : ''}">
          <span class="fixture-status-icon" aria-hidden="true"></span>
          ${lineupLabel(match)}
        </span>
        ${linkTo(source, t('calendarSource'), 'fixture-source')}
      </div>
      ${broadcastPanel(match, country)}
    </li>`;
  }).join('');
  updateSection(main.querySelector('.upcoming-content'), cards
    ? `<ol class="fixture-grid" role="list">${cards}</ol>`
    : `<p class="fixture-empty muted">${t('noUpcomingMatches')}</p>`);
}

function videoBlock(video, number, alternate) {
  if (!video) return `<p class="muted">${t('videoPending')}</p>`;
  const canEmbed = video.embed !== false && /^[\w-]{11}$/.test(video.youtubeId ?? '');
  const start = video.start ?? 0;
  const end = canEmbed && Number.isInteger(video.end) && video.end > start ? video.end : null;
  const title = t(end !== null ? 'playGoal' : video.start != null ? 'playFromGoal' : 'viewVideo', { number });
  const direct = linkTo(video.url, canEmbed ? t('original') : title, canEmbed ? 'video-source' : 'video-link');
  if (!direct) return '';
  return `<div class="goal-video">${canEmbed ? `<button type="button" class="video-play" data-video="${escape(video.youtubeId)}" data-video-start="${start}" data-video-end="${end ?? ''}" aria-label="${title}">
    <span class="play-icon" aria-hidden="true"></span><span><strong>${title}</strong><span>${escape(labelName(video.label, lang))}</span></span>
    </button>` : `<div class="video-link-box"><span class="play-icon" aria-hidden="true"></span><div>${direct}<span>${escape(labelName(video.label, lang))}</span></div></div>`}
    ${end === null && !video.singleGoal ? `<p class="video-note muted">${t('videoMayIncludeOtherGoals')}</p>` : ''}
    <div class="video-sources">${canEmbed ? direct : ''}
      ${linkTo(alternate?.url, t('alternateVideo'), 'video-source')}</div></div>`;
}

function detail(goal, selectedCount) {
  return `<article class="goal-detail" aria-labelledby="goal-title" tabindex="-1">
    <p class="detail-number" id="goal-title">${t('goalNumber', { number: goal.number })}</p>
    <h2>${goalScore(goal)}</h2>
    <p class="muted">${info([formatDate(goal.date), goal.minute, labelName(goal.competition, lang)])}</p>
    ${goal.tags.length ? `<div class="tags">${tags(goal)}</div>` : `<p class="tag muted">${t('unverified')}</p>`}
    ${videoBlock(goal.video, goal.number, goal.alternateVideo)}
    ${goal.description ? `<p class="goal-description">${escape(goalCopy(goal, 'description', lang))}</p>` : ''}
    ${goal.score && goal.score !== goal.result ? `<p class="muted">${t('scoreWhen')} <strong>${escape(goal.score)}</strong></p>` : ''}
    ${goal.note ? `<p class="goal-note">${escape(goalCopy(goal, 'note', lang))}</p>` : ''}
    <div class="goal-sources">${linkTo(goal.source || goal.archiveSource, t('viewSource'), 'text-link')}
      ${goal.detailSource !== goal.source ? linkTo(goal.detailSource, t('finishSource'), 'text-link') : ''}
      <div class="goal-step" role="group" aria-label="${t('pagination')}">
        ${goal.number > 1 ? `<a href="${goalUrl({ number: goal.number - 1 })}" data-goal="${goal.number - 1}" aria-label="${t('previousGoal', { number: goal.number - 1 })}">${t('previous')}</a>` : ''}
        ${goal.number < selectedCount ? `<a href="${goalUrl({ number: goal.number + 1 })}" data-goal="${goal.number + 1}" aria-label="${t('nextGoal', { number: goal.number + 1 })}">${t('next')}</a>` : ''}
      </div>
    </div>
    <a class="back-to-results" href="#archive-results">${t('backToResults')}</a>
  </article>`;
}

async function request(path, signal) {
  const response = await fetch(path, { signal, headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(t('requestError'));
  return response.json();
}

function startHistory(state, initialArchive) {
  main.innerHTML = `<header class="page-heading"><h1>${t('goalHistory')}</h1>
    <p class="muted">${t('archiveIntro')}</p></header>
    <form id="filters" class="filters" role="search">
      <label class="search-box"><span class="sr-only">${t('searchGoals')}</span><input type="search" name="q" placeholder="${t('searchPlaceholder')}" maxlength="120"></label>
      <details class="filter-options">
        <summary><span>${t('filterGoals')}</span><span class="filter-count" hidden></span></summary>
        <div class="filter-fields">
          <label><span class="filter-label sr-only">${t('team')}</span><select name="team"><option value="">${t('team')}</option></select></label>
          <label><span class="filter-label sr-only">${t('finish')}</span><select name="type"><option value="">${t('finish')}</option></select></label>
          <label class="competition-filter"><span class="filter-label sr-only">${t('competition')}</span><select name="competition"><option value="">${t('competition')}</option></select></label>
          <label class="sort"><span class="filter-label sr-only">${t('order')}</span><select name="order"><option value="desc">${t('recent')}</option><option value="asc">${t('oldest')}</option></select></label>
        </div>
        <button class="filter-reset" type="button" data-reset hidden>${t('clearFilters')}</button>
      </details>
    </form>
    <div class="history-layout">
      <div class="detail-slot" id="detail-slot"></div>
      <section class="archive-results" id="archive-results" aria-label="${t('results')}" tabindex="-1"><p class="label results-label" id="results-count" role="status">${t('searching')}</p><div id="results"></div>
        <p class="archive-method muted">${t('archiveNote')} <a href="${pageUrl('/fuentes')}">${t('aboutArchive')}</a></p></section>
    </div>`;
  const form = main.querySelector('#filters');
  const filterOptions = form.querySelector('.filter-options');
  const filterCount = form.querySelector('.filter-count');
  const filterReset = form.querySelector('.filter-reset');
  const compact = matchMedia('(max-width: 820px)');
  const results = main.querySelector('#results');
  const detailSlot = main.querySelector('#detail-slot');
  const resultsCount = main.querySelector('#results-count');
  const names = ['q', 'team', 'competition', 'type', 'order'];
  let currentPage = Number(params.get('pagina')) || 1;
  let selected = Number(params.get('gol')) || 0;
  let explicitGoal = selected > 0;
  let activeDetail = 0;
  let data;
  let loadResults;
  let loadDetail;
  let searchTimer;
  const initial = Object.fromEntries(names.map((name) => [name, params.get(name) ?? (name === 'order' ? 'desc' : '')]));
  form.elements.q.value = initial.q;
  form.elements.order.value = initial.order;
  filterOptions.open = !compact.matches;

  function updateFilterLabels() {
    const active = names.slice(1).filter((name) => form.elements[name].value && (name !== 'order' || form.elements[name].value !== 'desc')).length;
    for (const [name, wide, narrow] of [['team', 'team', 'allTeams'], ['competition', 'competition', 'allCompetitions'], ['type', 'finish', 'allFinishes']]) {
      form.elements[name].options[0].textContent = t(compact.matches ? narrow : wide);
    }
    filterCount.hidden = !active;
    filterCount.textContent = active ? numberFormat.format(active) : '';
    filterReset.hidden = !active;
  }

  compact.addEventListener('change', () => {
    filterOptions.open = !compact.matches;
    updateFilterLabels();
  });

  function setOptions(result, values) {
    const groups = [['team', t('team'), result.filters.teams, opponentName],
      ['competition', t('competition'), result.filters.competitions, shotName],
      ['type', t('finish'), [...result.filters.types, 'Sin clasificar'], shotName]];
    for (const [name, title, options, display] of groups) {
      const select = form.elements[name];
      select.replaceChildren(new Option(title, ''), ...options.map((option) => new Option(display(option), option)));
      select.value = values[name] || '';
    }
    updateFilterLabels();
  }

  function updateUrl() {
    const query = new URLSearchParams();
    for (const name of names) {
      const value = form.elements[name].value;
      if (value && !(name === 'order' && value === 'desc')) query.set(name, value);
    }
    if (currentPage > 1) query.set('pagina', currentPage);
    if (explicitGoal && selected) query.set('gol', selected);
    window.history.replaceState(null, '', pageUrl(`/historial${query.size ? `?${query}` : ''}`));
  }

  function updatePageCopy(goal) {
    const filtered = ['q', 'team', 'competition', 'type'].some((name) => form.elements[name].value.trim()) ||
      form.elements.order.value === 'asc';
    const { title, description } = pageMeta(view, lang, { goal, page: filtered ? 1 : currentPage });
    document.title = title;
    document.querySelector('meta[name="description"]').content = description;
  }

  function drawResults() {
    resultsCount.textContent = t(data.total === 1 ? 'oneResult' : 'manyResults', { number: numberFormat.format(data.total) });
    const pager = data.pages > 1 ? `<div class="pagination" aria-label="${t('pagination')}">
      <button type="button" class="button outline" data-page="${data.page - 1}" ${data.page === 1 ? 'disabled' : ''}>${t('previous')}</button>
      <span>${t('page', { current: data.page, total: data.pages })}</span>
      <button type="button" class="button outline" data-page="${data.page + 1}" ${data.page === data.pages ? 'disabled' : ''}>${t('next')}</button></div>` : '';
    results.innerHTML = data.total ? table(data.goals, { current: selected, inArchive: true }) + pager :
      `<div class="empty"><h2>${t('noResults')}</h2><p>${t('adjustResults')}</p><button class="button outline" type="button" data-reset>${t('clearFilters')}</button></div>`;
  }

  async function selectGoal(number, focus = false, initialGoal = null) {
    selected = number;
    if (focus) explicitGoal = true;
    if (data) drawResults();
    updateUrl();
    if (!number) {
      loadDetail?.abort();
      detailSlot.innerHTML = '';
      activeDetail = 0;
      updatePageCopy();
      return;
    }
    if (number === activeDetail && !focus) return;
    loadDetail?.abort();
    const controller = new AbortController();
    loadDetail = controller;
    try {
      const goal = initialGoal ?? data?.goals.find((g) => g.number === number) ??
        await request(`/api/goals/${number}`, controller.signal);
      if (controller.signal.aborted) return;
      detailSlot.innerHTML = detail(goal, state.count);
      updatePageCopy(explicitGoal ? goal : null);
      activeDetail = number;
      if (focus) {
        const article = detailSlot.querySelector('article');
        if (compact.matches) scrollToContent(article);
        else article.focus({ preventScroll: true });
        animateChange(article, { distance: 5, duration: 280 });
      }
    } catch (error) {
      if (error.name === 'AbortError') return;
      detailSlot.innerHTML = `<p class="empty">${t('goalError')}</p>`;
      activeDetail = 0;
    }
  }

  async function refresh(values, keepSelection = false) {
    loadResults?.abort();
    const controller = new AbortController();
    loadResults = controller;
    const query = new URLSearchParams({ ...values, page: currentPage });
    results.setAttribute('aria-busy', 'true');
    try {
      const next = await request(`/api/goals?${query}`, controller.signal);
      if (controller.signal.aborted) return;
      data = next;
      currentPage = data.page;
      if (!keepSelection) explicitGoal = false;
      setOptions(data, values);
      await selectGoal(keepSelection && selected ? selected : compact.matches ? 0 : data.goals[0]?.number ?? 0);
    } catch (error) {
      if (error.name === 'AbortError') return;
      resultsCount.textContent = t('archiveError');
      results.innerHTML = `<div class="empty"><p>${t('resultsError')}</p><button class="button outline" data-retry>${t('retry')}</button></div>`;
    } finally {
      if (loadResults === controller) results.removeAttribute('aria-busy');
    }
  }

  const currentValues = () => Object.fromEntries(new FormData(form));
  const newSearch = () => {
    clearTimeout(searchTimer);
    currentPage = 1;
    void refresh(currentValues());
  };
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    newSearch();
  });
  form.elements.q.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(newSearch, 220);
  });
  form.addEventListener('change', (event) => {
    if (event.target.matches('select')) {
      updateFilterLabels();
      newSearch();
    }
  });
  main.addEventListener('click', (event) => {
    const item = event.target.closest('[data-goal], [data-page], [data-reset], [data-retry], [data-video]');
    if (!item) return;
    if (item.hasAttribute('data-goal')) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      void selectGoal(Number(item.dataset.goal), true);
    }
    if (item.hasAttribute('data-page')) {
      currentPage = Number(item.dataset.page);
      void refresh(currentValues());
    }
    if (item.hasAttribute('data-retry')) void refresh(currentValues());
    if (item.hasAttribute('data-reset')) {
      for (const name of names) form.elements[name].value = name === 'order' ? 'desc' : '';
      updateFilterLabels();
      newSearch();
    }
    if (/^[\w-]{11}$/.test(item.dataset.video ?? '')) {
      const iframe = document.createElement('iframe');
      const start = Math.max(0, Number.parseInt(item.dataset.videoStart, 10) || 0);
      const end = Number.parseInt(item.dataset.videoEnd, 10);
      const playback = new URLSearchParams({ autoplay: '1', playsinline: '1', start });
      if (end > start) playback.set('end', end);
      iframe.src = `https://www.youtube-nocookie.com/embed/${item.dataset.video}?${playback}`;
      iframe.title = item.getAttribute('aria-label');
      iframe.allow = 'autoplay; encrypted-media; picture-in-picture';
      iframe.allowFullscreen = true;
      item.replaceWith(iframe);
      iframe.focus();
    }
  });

  if (initialArchive) {
    data = initialArchive.results;
    currentPage = data.page;
    setOptions(data, initial);
    void selectGoal(selected || (compact.matches ? 0 : data.goals[0]?.number ?? 0), false, initialArchive.selected);
  } else {
    void refresh(initial, true);
  }
}

function renderSources(state) {
  main.innerHTML = `<article class="sources">
    <header class="page-heading"><h1>${t('sources')}</h1></header>
    <h2>${t('whatCounts')}</h2>
    <p>${t('rules')}</p>
    <h2>${t('verifiedHistory')}</h2>
    <p>${t('archiveSource', {
      count: numberFormat.format(state.attribution.count),
      cutoff: escape(formatDate(state.attribution.cutoff)),
      wiki: linkTo(state.attribution.url, t('wikipedia'), 'text-link'),
      license: linkTo(state.attribution.license, 'CC BY-SA 4.0', 'text-link'),
    })}</p>
    <h2>${t('liveSources')}</h2>
    <p>${t('providerRules', { api: linkTo('https://www.api-football.com/documentation-v3', 'API-Football', 'text-link') })}</p>
    <p>${escape(statusText(state)[1])}.${state.lastSync ? ` ${t('lastUpdate', { time: escape(formatTime(state.lastSync)) })}` : ''}</p>
    <p>${t('backupSources', {
      espn: linkTo('https://www.espn.com/soccer/scoreboard', 'ESPN', 'text-link'),
      fotmob: linkTo('https://www.fotmob.com/leagues/10074/matches/super-cup', 'FotMob', 'text-link'),
    })}</p>
    <h2>${t('upcomingMatches')}</h2>
    <p>${t('calendarRules')}</p>
    <h2>${t('videoSources')}</h2>
    <p>${t('videoRules')}</p>
  </article>`;
}

function loadStatus() {
  const demo = view === '/' && ['revision', 'confirmado'].includes(params.get('demo'));
  const path = demo ? `/api/demo?estado=${params.get('demo')}` : '/api/status';
  const payload = document.querySelector('#initial-state');
  const boot = payload ? JSON.parse(payload.textContent) : null;
  if (boot?.missing) return;
  let initialized = false;
  let lastView = '';
  let currentMatch = null;

  function applyState(state, archive) {
    currentMatch = state.liveMatch;
    updateMatchNav(state);
    if (view === '/historial' && !initialized) startHistory(state, archive);
    if (view === '/fuentes' && !initialized) renderSources(state);
    if (view === '/') {
      const visibleState = JSON.stringify([state.count, state.latestGoal, state.liveMatch, state.pendingMatch, state.upcomingMatches,
        state.lastMatch, state.observation, state.health, state.demo, state.country]);
      if (visibleState !== lastView) {
        renderHome(state);
        lastView = visibleState;
      }
    }
    initialized = true;
    return state.health === 'archive' ? 60_000 : state.liveMatch || state.pendingMatch || state.health === 'connecting' ? 10_000 : 45_000;
  }

  let socket;
  let pollTimer;
  let requestPending = false;
  let updateQueued = false;
  const enablesLive = !demo && view === '/' && location.protocol === 'https:' && typeof WebSocket !== 'undefined';

  function schedulePoll(delay) {
    clearTimeout(pollTimer);
    if (!demo) pollTimer = setTimeout(tick, socket?.readyState === WebSocket.OPEN ? 60_000 : delay);
  }

  async function tick() {
    if (requestPending) {
      updateQueued = true;
      return;
    }
    requestPending = true;
    let delay = 60_000;
    try {
      delay = applyState(await request(path));
    } catch {
      updateMatchNav({ health: 'degraded', liveMatch: currentMatch }, t('scoreboardError'));
      if (!initialized) main.innerHTML = `<div class="empty"><h1>${t('dataError')}</h1><p>${t('reloadHelp')}</p><a href="" class="button">${t('reload')}</a></div>`;
    } finally {
      requestPending = false;
    }
    if (updateQueued) {
      updateQueued = false;
      void tick();
    } else schedulePoll(delay);
  }

  function connectLive() {
    socket = new WebSocket(`wss://${location.host}/api/live`);
    socket.addEventListener('message', (event) => {
      if (event.data === 'update') void tick();
    });
    socket.addEventListener('close', () => {
      socket = null;
      void tick();
      setTimeout(connectLive, 15_000);
    });
  }

  if (boot) schedulePoll(applyState(boot.state, boot.archive));
  else void tick();
  if (enablesLive) connectLive();
}

loadStatus();
