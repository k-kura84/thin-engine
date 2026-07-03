// sw.js — アプリシェルのキャッシュのみ。GitHub API 呼び出しはキャッシュせず素通し（常に最新を試みる）。
const CACHE = 'thin-engine-shell-v1';
const SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/app.js',
  './js/db.js',
  './js/github.js',
  './js/capturemd.js',
  './js/capture.js',
  './js/process.js',
  './js/settings.js',
  './js/sync.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.hostname === 'api.github.com') return; // API はそのまま
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
