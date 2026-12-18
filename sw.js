// Service worker chỉ để nhận Web Push (không cache trang).
self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(self.clients.claim());
});

self.addEventListener('push', function (e) {
  var d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch (err) {
    d = { body: e.data ? e.data.text() : '' };
  }
  // iOS bắt buộc mỗi push phải hiện thông báo.
  e.waitUntil(
    self.registration.showNotification(d.title || 'BaBayBite', {
      body: d.body || '',
      tag: d.tag,
      renotify: Boolean(d.tag),
      icon: './assets/icon-192.png',
      badge: './assets/icon-192.png',
      data: { url: d.url || './' }
    })
  );
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        if (list[i].url.indexOf(self.registration.scope) === 0 && 'focus' in list[i]) return list[i].focus();
      }
      return self.clients.openWindow(url);
    })
  );
});
