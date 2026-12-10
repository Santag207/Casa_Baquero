// App del equipo: avisos en el celular y mensaje cuando no hay internet.
// No guarda reservas ni datos de nadie en el aparato.
const CACHE = 'casa-baquero-v1';
const SIN_CONEXION = '/sin-conexion.html';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(SIN_CONEXION)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((nombres) => Promise.all(nombres.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => caches.match(SIN_CONEXION)));
});

self.addEventListener('push', (e) => {
  let d = {};
  try {
    d = e.data?.json() ?? {};
  } catch {
    /* aviso sin datos */
  }
  e.waitUntil(
    self.registration.showNotification(d.titulo || 'Casa Baquero', {
      body: d.texto || '',
      icon: '/icono-192.png',
      badge: '/icono-192.png',
      tag: d.etiqueta || undefined,
      data: { ruta: d.ruta || '/app' },
    })
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  // Solo rutas de esta misma página.
  const ruta = String(e.notification.data?.ruta || '/app');
  const destino = new URL(ruta.startsWith('/') && !ruta.startsWith('//') ? ruta : '/app', self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((abiertas) => {
      const una = abiertas.find((c) => 'navigate' in c);
      return una ? una.navigate(destino).then((c) => c?.focus()) : self.clients.openWindow(destino);
    })
  );
});
