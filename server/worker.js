import { DurableObject } from 'cloudflare:workers';
import { initWasm } from '@resvg/resvg-wasm';
import socialWasm from '@resvg/resvg-wasm/index_bg.wasm';
import socialFont from './fonts/barlow-condensed-bold.bin';
import { loadBroadcastGuides, tvGuideInterval } from './broadcasts.js';
import { ApiFootball, MatchFeed } from './football.js';
import { canonicalRedirect } from './seo.js';
import { isSiteRoute, serveSite } from './site.js';
import { renderSocialImage } from './social-image.js';

let socialRenderer;

export class MatchTracker extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get(['snapshot', 'failures', 'deployedVersion', 'tvGuides']);
      const store = {
        get: () => saved.get('snapshot') ?? { matches: [], lastSync: null },
        save: (snapshot) => ctx.storage.put('snapshot', snapshot),
      };
      const key = env.API_FOOTBALL_KEY?.trim();
      const provider = key ? new ApiFootball(key, { env, minRequestInterval: 6_500 }) : null;
      this.feed = new MatchFeed(store, provider, env);
      this.feed.failures = saved.get('failures') ?? 0;
      if (this.feed.failures) this.feed.failure = 'El proveedor no respondió correctamente.';
      this.tvGuides = saved.get('tvGuides') ?? { checkedAt: 0, data: {} };
      this.deployedVersion = saved.get('deployedVersion');
      this.nextRefresh = await ctx.storage.getAlarm();
      if (key && this.nextRefresh === null) await this.scheduleRefresh(Date.now());
    });
  }

  async fetch(request) {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.send('update');
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(socket) {
    socket.close(1008, 'Live feed is read-only');
  }

  async read(version) {
    const now = Date.now();
    if (this.feed.provider && version && version !== this.deployedVersion) {
      this.deployedVersion = version;
      if (!this.feed.lastBackupCalendar || this.feed.failures || this.feed.state(now).liveMatch) await this.scheduleRefresh(now);
      await this.ctx.storage.put('deployedVersion', version);
    }
    this.refreshTvIfDue(now);
    const state = this.feed.state(now);
    const live = state.liveMatch;
    const overdueLive = live && now - live.updatedAt >= 2 * (live.espnId || live.fotmobPath ?
      this.feed.backupDelay : this.feed.liveDelay);
    if (this.feed.provider && overdueLive && now - (this.lastRefreshStarted ?? 0) >= this.feed.backupDelay) {
      await this.refreshFeed();
      return { ...this.feed.state(), broadcastGuides: this.tvGuides.data };
    }
    if (this.feed.provider && (this.nextRefresh === null || now >= this.nextRefresh)) {
      this.ctx.waitUntil(this.refreshFeed());
    }
    return { ...state, broadcastGuides: this.tvGuides.data };
  }

  notifyClients() {
    for (const socket of this.ctx.getWebSockets()) {
      if (socket.readyState === WebSocket.OPEN) {
        try { socket.send('update'); } catch { socket.close(1011, 'Reconnect'); }
      }
    }
  }

  refreshTvIfDue(now) {
    if (this.refreshingTv || now - this.tvGuides.checkedAt < tvGuideInterval) return;
    this.refreshingTv = this.updateTv(now).finally(() => { this.refreshingTv = null; });
    this.ctx.waitUntil(this.refreshingTv);
  }

  async updateTv(now) {
    const data = await loadBroadcastGuides(this.tvGuides.data, now);
    const snapshot = { checkedAt: now, data };
    await this.ctx.storage.put('tvGuides', snapshot);
    this.tvGuides = snapshot;
    this.notifyClients();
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
    this.lastRefreshStarted = Date.now();
    this.refreshTvIfDue(this.lastRefreshStarted);
    const before = this.feed.state();
    try {
      await this.feed.refresh();
      const after = this.feed.state();
      if (before.lastSync !== after.lastSync || before.health !== after.health) {
        this.notifyClients();
      }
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
    if (url.pathname === '/api/live') {
      if (request.method !== 'GET' || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return new Response('WebSocket upgrade required', { status: 426 });
      }
      const origin = request.headers.get('Origin');
      if (origin && origin !== url.origin) return new Response(null, { status: 403 });
      return env.MATCH_TRACKER.getByName('career').fetch(request);
    }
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
