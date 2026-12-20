import { DurableObject } from 'cloudflare:workers';
import { initWasm } from '@resvg/resvg-wasm';
import socialWasm from '@resvg/resvg-wasm/index_bg.wasm';
import socialFont from './fonts/barlow-condensed-bold.bin';
import { ApiFootball, MatchFeed } from './football.js';
import { canonicalRedirect } from './seo.js';
import { isSiteRoute, serveSite } from './site.js';
import { renderSocialImage } from './social-image.js';

let socialRenderer;

export class MatchTracker extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get(['snapshot', 'failures', 'deployedVersion']);
      const store = {
        get: () => saved.get('snapshot') ?? { matches: [], lastSync: null },
        save: (snapshot) => ctx.storage.put('snapshot', snapshot),
      };
      const key = env.API_FOOTBALL_KEY?.trim();
      const provider = key ? new ApiFootball(key, { env, minRequestInterval: 6_500 }) : null;
      this.feed = new MatchFeed(store, provider, env);
      this.feed.failures = saved.get('failures') ?? 0;
      if (this.feed.failures) this.feed.failure = 'El proveedor no respondió correctamente.';
      this.deployedVersion = saved.get('deployedVersion');
      this.nextRefresh = await ctx.storage.getAlarm();
      if (key && this.nextRefresh === null) await this.scheduleRefresh(Date.now());
    });
  }

  async read(version) {
    const now = Date.now();
    if (this.feed.provider && version && version !== this.deployedVersion) {
      this.deployedVersion = version;
      if (!this.feed.lastBackupCalendar || this.feed.failures || this.feed.state(now).stale) await this.scheduleRefresh(now);
      await this.ctx.storage.put('deployedVersion', version);
    }
    if (this.feed.provider && (this.nextRefresh === null || now - this.nextRefresh >= 30_000)) {
      this.ctx.waitUntil(this.refreshFeed());
    }
    return this.feed.state(now);
  }

  async scheduleRefresh(at) {
    this.nextRefresh = at;
    await this.ctx.storage.setAlarm(at);
  }

  refreshFeed() {
    this.refreshing ??= this.updateFeed().finally(() => { this.refreshing = null; });
    return this.refreshing;
  }

  async updateFeed() {
    try {
      await this.feed.refresh();
      await this.ctx.storage.put('failures', this.feed.failures);
    } finally {
      await this.scheduleRefresh(Date.now() + this.feed.nextDelay());
    }
  }

  async alarm() {
    if (!this.feed.provider || this.nextRefresh > Date.now()) return;
    await this.refreshFeed();
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const destination = canonicalRedirect(url);
    if (destination) return Response.redirect(destination, 301);
    if (url.pathname === '/index.html') return Response.redirect(new URL('/' + url.search, url), 302);
    if (!isSiteRoute(url.pathname)) return env.ASSETS.fetch(request);
    const getFeedState = async () => ({
      ...await env.MATCH_TRACKER.getByName('career').read(env.DEPLOYMENT?.id),
      country: request.cf?.country,
    });
    const response = await serveSite(url, request.method, getFeedState, async () => {
      const template = await env.ASSETS.fetch(new Request(new URL('/index.html', url)));
      if (!template.ok) throw new Error('No se encontró la plantilla de la web.');
      return template.text();
    }, async (count, milestone, lang) => {
      const background = await env.ASSETS.fetch(new Request(new URL('/assets/social-card.jpg', url)));
      if (!background.ok) throw new Error('No se encontró la imagen para compartir.');
      const bytes = new Uint8Array(await background.arrayBuffer());
      socialRenderer ??= initWasm(socialWasm);
      await socialRenderer;
      return renderSocialImage(count, milestone, lang, bytes.toBase64(), socialFont);
    });
    return request.method === 'HEAD' ? new Response(null, response) : response;
  },
};
