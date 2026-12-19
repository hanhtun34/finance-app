/* ငွေစာရင်း Finance service worker.
   Purpose: reopen the app offline (app-shell cache) and receive
   admin push notifications while the app is closed.
   Deployment: this file must sit beside index.html as sw.js in the
   GitHub Pages copy to control the page (a service worker can only
   control pages at or below its own path). The copy under assets/
   still registers for push where the root file is absent, but it
   cannot cache/control the page itself — the app says so honestly.
   Finance data is never cached here: Supabase API traffic always
   goes to the network, and data lives in local storage / vault. */
const CACHE = 'ngwe-sayin-shell-v7';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.allSettled(SHELL.map((url) => cache.add(url))))
      .then(() => {
        // First install: take over immediately so offline reopen works
        // without a second visit. Updates keep waiting so the app can
        // show its "new version, refresh when ready" toast instead of
        // swapping code mid-entry.
        if (!self.registration.active) return self.skipWaiting();
        return undefined;
      })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // API / auth traffic: network only, never cached.
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    // Network first so updates arrive; cache fallback reopens offline.
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put('./index.html', copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match('./index.html').then((hit) => hit || caches.match('./')))
    );
    return;
  }
  // Same-origin static assets: stale-while-revalidate.
  event.respondWith(
    caches.match(req).then((hit) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => hit);
      return hit || network;
    })
  );
});

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (_) {
    try { data = { title: 'ငွေစာရင်း Finance', body: event.data ? event.data.text() : '' }; } catch (_) {}
  }
  const title = String(data.title || 'ငွေစာရင်း Finance').slice(0, 80);
  const body = String(data.body || '').slice(0, 240);
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: './icon-192.png',
      badge: './icon-192.png',
      tag: 'ngwe-sayin-admin',
      data: { url: typeof data.url === 'string' && data.url ? data.url : './' }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
      return undefined;
    })
  );
});
