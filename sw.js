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
const CACHE = 'ngwe-sayin-shell-v11';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './icon.svg'];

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

/* Admin inbox: every received push is also stored in IndexedDB so
   the app can import it into the bell Notification Center on next
   open/focus — including pushes received while the app was fully
   closed. The page reads the same database (same origin), dedupes
   by id, and owns the read/unread flag from then on. Only the
   admin title/body/time are stored here, never finance data. */
const ADMIN_INBOX_DB = 'ngwe-sayin-admin-noti-v1';
const ADMIN_INBOX_STORE = 'inbox';
const ADMIN_INBOX_MAX = 50;
const ADMIN_INBOX_MAX_AGE_MS = 90 * 86400000;

function adminInboxDb() {
  return new Promise((resolve, reject) => {
    if (!self.indexedDB) { reject(new Error('no-idb')); return; }
    const open = self.indexedDB.open(ADMIN_INBOX_DB, 1);
    open.onupgradeneeded = () => {
      if (!open.result.objectStoreNames.contains(ADMIN_INBOX_STORE)) {
        open.result.createObjectStore(ADMIN_INBOX_STORE, { keyPath: 'id' });
      }
    };
    open.onerror = () => reject(open.error || new Error('idb-open'));
    open.onsuccess = () => resolve(open.result);
  });
}

async function storeAdminNoti(item) {
  const db = await adminInboxDb();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(ADMIN_INBOX_STORE, 'readwrite');
      const store = tx.objectStore(ADMIN_INBOX_STORE);
      const getReq = store.get(item.id);
      getReq.onsuccess = () => {
        // Redelivery of the same id must not reset the read flag.
        if (!getReq.result) store.put(item);
      };
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error('idb-tx'));
      tx.onabort = () => reject(tx.error || new Error('idb-abort'));
    });
    // Prune: newest ADMIN_INBOX_MAX, nothing older than 90 days.
    const all = await new Promise((resolve, reject) => {
      const tx = db.transaction(ADMIN_INBOX_STORE, 'readonly');
      const req = tx.objectStore(ADMIN_INBOX_STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error || new Error('idb-getall'));
    });
    const cutoff = Date.now() - ADMIN_INBOX_MAX_AGE_MS;
    const sorted = all
      .filter((x) => x && typeof x.id === 'string')
      .sort((a, b) => (Number(b.receivedAt) || 0) - (Number(a.receivedAt) || 0));
    const drop = sorted.filter((x, i) =>
      i >= ADMIN_INBOX_MAX || (Number(x.receivedAt) || 0) < cutoff);
    if (drop.length) {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(ADMIN_INBOX_STORE, 'readwrite');
        const store = tx.objectStore(ADMIN_INBOX_STORE);
        for (const x of drop) store.delete(x.id);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error || new Error('idb-prune'));
        tx.onabort = () => reject(tx.error || new Error('idb-abort'));
      });
    }
  } finally {
    db.close();
  }
}

function adminNotiId(data, title, body, receivedAt) {
  const given = String(data.id || data.notificationId || '').trim();
  if (/^[A-Za-z0-9_-]{1,80}$/.test(given)) return given;
  let h = 0x811c9dc5;
  const text = title + '|' + body;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  }
  return 'push-' + receivedAt + '-' + (h >>> 0).toString(16);
}

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (_) {
    try { data = { title: 'ငွေစာရင်း Finance', body: event.data ? event.data.text() : '' }; } catch (_) {}
  }
  if (!data || typeof data !== 'object') data = {};
  const title = String(data.title || 'ငွေစာရင်း Finance').slice(0, 80);
  const body = String(data.body || '').slice(0, 240);
  const receivedAt = Date.now();
  const item = {
    id: adminNotiId(data, title, body, receivedAt),
    title,
    body,
    url: typeof data.url === 'string' && data.url ? data.url.slice(0, 300) : './',
    receivedAt,
    read: false
  };
  event.waitUntil(Promise.all([
    // Store first-class: a storage failure must never swallow the
    // visible notification, and vice versa.
    storeAdminNoti(item).catch(() => {}),
    self.registration.showNotification(title, {
      body,
      icon: './icon-192.png',
      badge: './icon-192.png',
      tag: 'ngwe-sayin-admin-' + item.id,
      data: { url: item.url, id: item.id }
    }),
    // Live-update any open app window (badge + Notification Center).
    self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          try { client.postMessage({ type: 'admin-noti-received', item }); } catch (_) {}
        }
      })
      .catch(() => {})
  ]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const id = typeof data.id === 'string' ? data.id : '';
  let target = data.url || './';
  if (id) {
    try {
      const u = new URL(target, self.registration.scope);
      u.searchParams.set('adminNoti', id);
      target = u.href;
    } catch (_) {}
  }
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          try { client.postMessage({ type: 'admin-noti-click', id }); } catch (_) {}
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
      return undefined;
    })
  );
});
