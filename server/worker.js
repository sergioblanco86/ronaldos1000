import { DurableObject } from 'cloudflare:workers';
import { ApiFootball, MatchFeed } from './football.js';
import { canonicalRedirect } from './seo.js';
import { isSiteRoute, serveSite } from './site.js';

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
      if (key && (await ctx.storage.getAlarm()) === null) await ctx.storage.setAlarm(Date.now());
    });
  }

  async read(version) {
    if (this.feed.provider && version && version !== this.deployedVersion) {
      this.deployedVersion = version;
      if (this.feed.failures) await this.ctx.storage.setAlarm(Date.now());
      await this.ctx.storage.put('deployedVersion', version);
    }
    return this.feed.state();
  }

  async alarm() {
    if (!this.feed.provider) return;
    await this.feed.refresh();
    await this.ctx.storage.put('failures', this.feed.failures);
    await this.ctx.storage.setAlarm(Date.now() + this.feed.nextDelay());
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const destination = canonicalRedirect(url);
    if (destination) return Response.redirect(destination, 301);
    if (url.pathname === '/index.html') return Response.redirect(new URL('/' + url.search, url), 302);
    if (!isSiteRoute(url.pathname)) return env.ASSETS.fetch(request);
    const getFeedState = () => env.MATCH_TRACKER.getByName('career').read(env.DEPLOYMENT?.id);
    const response = await serveSite(url, request.method, getFeedState, async () => {
      const template = await env.ASSETS.fetch(new Request(new URL('/index.html', url)));
      if (!template.ok) throw new Error('No se encontró la plantilla de la web.');
      return template.text();
    });
    return request.method === 'HEAD' ? new Response(null, response) : response;
  },
};
