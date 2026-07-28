const CACHE_NAME = 'cloak-clear-v15';
const ASSETS = [
    '/',
    '/static/images/logo.svg',
    '/static/js/app.js',
    '/static/js/exif-worker.js',
    '/static/js/fawkes/cloaker.js',
    '/static/js/fawkes/face-detector.js',
    '/static/js/fawkes/preprocess.js',
    '/static/js/fawkes/optimizer.js',
    '/static/js/fawkes/merge.js',
    '/static/models/fawkes-config.json',
];

self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
        )
    );
});

self.addEventListener('fetch', (e) => {
    const url = new URL(e.request.url);

    if (url.pathname.startsWith('/static/models/') && !url.pathname.endsWith('fawkes-config.json')) {
        e.respondWith(
            caches.open(CACHE_NAME).then((cache) =>
                cache.match(e.request).then((r) =>
                    r ||
                    fetch(e.request).then((resp) => {
                        cache.put(e.request, resp.clone());
                        return resp;
                    })
                )
            )
        );
        return;
    }

    e.respondWith(caches.match(e.request).then((response) => response || fetch(e.request)));
});
