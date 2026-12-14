const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const arrivalEase = 'cubic-bezier(0.16, 1, 0.3, 1)';
let currentAnchor;

export function scrollToContent(target, smooth = true) {
  target.focus({ preventScroll: true });
  target.scrollIntoView({ behavior: smooth && !reducedMotion.matches ? 'smooth' : 'instant', block: 'start' });
}

export function animateChange(element, { distance = 8, duration = 330 } = {}) {
  if (!element || reducedMotion.matches || !element.animate) return;
  element.animate([
    { opacity: 0.72, transform: `translateY(${distance}px)` },
    { opacity: 1, transform: 'translateY(0)' },
  ], { duration, easing: arrivalEase });
}

export function watchReveals(container) {
  if (reducedMotion.matches || !('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      target.classList.add('in-view');
      observer.unobserve(target);
    }
  }, { threshold: 0.09 });
  for (const element of container.querySelectorAll('[data-reveal]')) observer.observe(element);
}

function readAnchor(hash) {
  if (!hash) return null;
  try { return document.getElementById(decodeURIComponent(hash.slice(1))); }
  catch { return null; }
}

function markAnchor(target) {
  currentAnchor?.classList.remove('anchor-arrived');
  currentAnchor = target;
  if (target?.matches('[data-anchor]')) target.classList.add('anchor-arrived');
}

export function positionInitialAnchor() {
  const target = readAnchor(location.hash);
  if (!target) return;
  markAnchor(target);
  target.scrollIntoView({ behavior: 'instant', block: 'start' });
}

export function installMotion() {
  window.addEventListener('pagereveal', ({ viewTransition }) => {
    document.querySelector('main').classList.toggle('page-arrival', !viewTransition);
  });
  if (!('onpagereveal' in window)) {
    window.addEventListener('pageshow', ({ persisted }) => {
      if (!persisted) document.querySelector('main').classList.add('page-arrival');
    });
  }

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href]');
    if (!link || link.target || link.hasAttribute('download')) return;
    const destination = new URL(link.href);
    if (destination.origin !== location.origin || destination.pathname !== location.pathname ||
        destination.search !== location.search) return;
    const target = readAnchor(destination.hash);
    if (!target) return;

    event.preventDefault();
    if (destination.hash !== location.hash) history.pushState(null, '', destination.hash);
    markAnchor(target);
    scrollToContent(target);
  });

  window.addEventListener('popstate', () => markAnchor(readAnchor(location.hash)));
}
