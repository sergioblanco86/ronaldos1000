import express from 'express';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { ApiFootball, MatchFeed } from './football.js';
import { isSiteRoute, securityHeaders, serveSite } from './site.js';
import { openStore } from './store.js';

const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
const pageTemplate = readFileSync(resolve(publicDir, 'index.html'), 'utf8');
const store = openStore(resolve(process.env.DATA_DIRECTORY || 'runtime'));
const key = process.env.API_FOOTBALL_KEY?.trim();
const feed = new MatchFeed(store, key ? new ApiFootball(key) : null);
feed.start();

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set(securityHeaders);
  next();
});
app.use(async (req, res, next) => {
  const url = new URL('http://localhost' + req.originalUrl);
  if (!isSiteRoute(url.pathname)) return next();
  const response = await serveSite(url, req.method, () => feed.state(), () => pageTemplate);
  res.status(response.status).set(Object.fromEntries(response.headers)).send(await response.text());
});
app.use(express.static(publicDir, { index: false }));

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';
const server = app.listen(port, host, () => {
  console.log(`CR7 / 1000 · http://${host}:${port}`);
  console.log(key ? 'Sincronización con API-Football activada.' : 'Modo archivo. API_FOOTBALL_KEY está vacía.');
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    feed.stop();
    server.close(() => {
      store.close();
      process.exit(0);
    });
  });
}
