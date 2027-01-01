// 홈 화면 앱 + 푸시 알림 수신용 서비스 워커
const CACHE = 'topaz-app-v10';
const FILES = ['./', 'index.html', 'app.css', 'icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'manifest.webmanifest', 'js/app.js', 'js/logic.js', 'js/media.js', 'js/xlsx.js', 'js/config.js', 'js/store-supabase.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
// 네트워크 우선, 끊기면 저장본
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // 고친 화면이 바로 보이도록, 브라우저가 들고 있던 옛 파일을 쓰지 않고 새것인지 매번 확인
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch { d = { title: '토파즈', body: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || '토파즈', { body: d.body || '', icon: 'icons/icon-192.png', data: { link: d.link || '#home' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL('./' + (e.notification.data?.link || '#home'), self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: 'window' }).then(ws => { const w = ws[0]; return w ? (w.navigate(url), w.focus()) : clients.openWindow(url); }));
});
