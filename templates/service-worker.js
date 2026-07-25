const CACHE_NAME = 'cloak-clear-v1';
const ASSETS = [
    '/',
    '/static/js/app.js',
    '/static/js/exif-worker.js'
];

// Installs the app to the browser's local device storage
self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
});

// Intercepts requests to load cached files instantly when offline
self.addEventListener('fetch', (e) => {
    e.respondWith(caches.match(e.request).then((response) => response || fetch(e.request)));
});