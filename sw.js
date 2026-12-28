// Service Worker: يخلي التطبيق يفتح من غير إنترنت (هيكل الصفحة + الأكواد + الأيقونات + الخطوط).
// فيديوهات المستخدم مش هنا: دي محفوظة في IndexedDB على جهازه ومش بتترفع لأي سيرفر.

const CACHE_NAME = 'huntergallery-web-v2';

const APP_SHELL = [
  './',
  './index.html',
  './css/style.css',
  './js/app.js',
  './js/i18n.js',
  './js/util.js',
  './js/db.js',
  './js/constants.js',
  './js/gallery.js',
  './js/setup.js',
  './js/trim.js',
  './js/player.js',
  './manifest.webmanifest',
  './fonts/Almarai-Regular.ttf',
  './fonts/Almarai-Bold.ttf',
  './fonts/Almarai-ExtraBold.ttf',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .catch(() => { /* لو ملف ناقص، التطبيق لسه يشتغل أونلاين */ })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // طلبات الصفحة: نجرب الشبكة الأول (عشان نجيب أي تحديث)، ولو مفيش إنترنت نرجع النسخة المحفوظة.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy)).catch(() => {});
          return response;
        })
        .catch(() => caches.match('./index.html').then((hit) => hit || caches.match('./')))
    );
    return;
  }

  // باقي الملفات: الكاش الأول وبعدين الشبكة (مع تحديث الكاش في الخلفية).
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
