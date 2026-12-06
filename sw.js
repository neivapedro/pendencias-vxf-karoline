// Service worker: funciona como app instalado, guarda os arquivos para abrir rápido
// e recebe as notificações no celular.
const VERSION = 'gp-v21';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/config.js', './js/util.js', './js/model.js', './js/store.js', './js/seed.js', './js/ui.js', './js/sheets.js',
  './js/importer.js', './js/push.js', './js/report-pdf.js', './js/report-text.js',
  './js/views/hoje.js', './js/views/clientes.js', './js/views/cliente.js', './js/views/calendario.js', './js/views/log.js', './js/views/relatorios.js', './js/views/ajustes.js', './js/views/painel.js', './js/views/quadro.js', './js/swipe.js', './js/idb.js', './js/morph.js', './js/theme.js',
  './vendor/supabase.min.js', './vendor/jspdf.umd.min.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Arquivos do app: rede primeiro (sempre a versão mais nova), cache se estiver sem internet.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    (e.request.mode === 'navigate' ? fetch(e.request.url, { cache: 'no-cache' }) : fetch(e.request, { cache: 'no-cache' })).then(res => {
      const copy = res.clone();
      if (res.ok) caches.open(VERSION).then(c => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});

// Notificações enviadas pelo servidor
self.addEventListener('push', (e) => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch { data = { title: 'Gestão - Pendências', body: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(data.title || 'Gestão - Pendências', {
    body: data.body || '',
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    tag: data.item_id || undefined,
    data: { item_id: data.item_id },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const id = e.notification.data?.item_id;
  const target = new URL(id ? `./#/item/${id}` : './#/hoje', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) {
      if (c.url.startsWith(self.registration.scope)) { c.focus(); if (id) c.postMessage({ type: 'open-item', id }); return; }
    }
    return self.clients.openWindow(target);
  }));
});
