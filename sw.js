// Service worker mínimo: permite instalar "Minha escala" como app. Não guarda nada em cache (sempre busca a versão atual).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
