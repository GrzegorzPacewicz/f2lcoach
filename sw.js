// Service Worker: network-first, cache jako zapas offline
const CACHE_NAME = 'f2lcoach-v2';
const ASSETS = [
    '/',
    '/index.html',
    '/student.html',
    '/css/style.css?v=2',
    '/js/lib/min2phase.js?v=1',
    '/js/scrambler.js?v=1',
    '/js/db.js?v=1',
    '/js/stats.js?v=1',
    '/js/app.js?v=1',
    '/manifest.json',
    '/icons/icon.svg',
];

self.addEventListener('install', e => {
    e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
    e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
        .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
    if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
    e.respondWith(
        fetch(e.request).then(res => {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(e.request, copy));
            return res;
        }).catch(() => caches.match(e.request))
    );
});
