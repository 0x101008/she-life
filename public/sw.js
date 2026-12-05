const CACHE = 'she-life-v74';
const SHELL = ['./', './index.html', './api-static.mjs?v=static1', './api-static.mjs', './style.css?v=20261201water7b', './style.css', './app.js', './app.js?v=20261201water7', './shared/tokens.mjs', './shared/persona.mjs', './shared/no-code.mjs', './shared/emoji.mjs',
  './shared/params.mjs',
  './shared/slang.mjs',
  './shared/water.mjs?v=20261201water7',
  './shared/water-shape.mjs?v=20261201water7',
  './avatar-192.png', './avatar-512.png', './manifest.webmanifest', './bg/sakura.webp', './bg/water-surface.webp',
  './bg/dusk.webp', './bg/mist.webp', './bg/sky.webp'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/api/')) return;
  // 页面导航：缓存优先秒开，后台取新版；断网时用缓存的壳。
  // 静态资源：缓存优先，后台更新；头像/背景/模块不用每次重新下载。
  event.respondWith((async () => {
    if (req.mode === 'navigate') {
      const isShell = url.pathname === '/' || url.pathname.endsWith('/index.html');
      const cachedPage = (await caches.match(req)) || (isShell ? await caches.match('./index.html') : null);
      // 页面导航必须网络优先：旧 HTML 缓存会让新版 JS 和旧 DOM 错位
      // （例如已经删掉的「当前上下文 —」还留在页面上）。
      try {
        const res = await Promise.race([
          fetch(req),
          new Promise((_, reject) => setTimeout(() => reject(new Error('nav timeout')), 12000)),
        ]);
        if (res.ok) caches.open(CACHE).then((cache) => cache.put(req, res.clone()));
        return res;
      } catch {
        if (cachedPage) return cachedPage;
        return Response.error();
      }
    }
    const cached = await caches.match(req);
    if (cached) {
      event.waitUntil(fetch(req).then((res) => {
        if (res.ok) return caches.open(CACHE).then((cache) => cache.put(req, res.clone()));
      }).catch(() => {}));
      return cached;
    }
    const res = await fetch(req);
    if (res.ok) caches.open(CACHE).then((cache) => cache.put(req, res.clone()));
    return res;
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const ts = Number(event.notification.data?.ts) || 0;
  event.waitUntil((async () => {
    const all = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const client = all.find((c) => {
      try { return new URL(c.url).origin === self.location.origin; } catch { return false; }
    });
    if (client) {
      await client.focus();
      client.postMessage({ type: 'notification-click', ts });
      return;
    }
    const win = await clients.openWindow(`./?notify=${ts}`);
    if (win) win.postMessage({ type: 'notification-click', ts });
  })());
});
