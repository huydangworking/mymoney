/* Gỡ service worker của bản điện thoại cũ: xóa bộ nhớ đệm rồi tự hủy đăng ký. Không đụng tới dữ liệu (localStorage). */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('mymoney-')).map(k => caches.delete(k))))
    .then(() => self.registration.unregister()));
});
