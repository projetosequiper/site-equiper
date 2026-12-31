/* Portal da casa (equiper.com.br/portal/): deixa a página abrir sem internet. Guarda só a página e o ícone, que são iguais para todo mundo.
   Os dados da casa (equipamentos, pedidos) ficam no próprio celular, guardados pela página, e NUNCA passam por aqui.
   Com internet, sempre abre a versão nova; sem internet, ou se o site demorar mais de 4 segundos, abre a guardada.
   Só cuida da pasta portal/ do site, e só apaga as guardas que começam com "portal-casa-": as das outras páginas do site não são daqui. */
const GUARDA = 'portal-casa-1', PAGINA = './', ICONES = ['./icones/apple-touch-icon-v2.png', './icones/icon-192-v2.png', './icones/favicon-32-v2.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(GUARDA).then(async c => { await c.add(new Request(PAGINA, { cache: 'no-cache' })); await Promise.all(ICONES.map(i => c.add(i).catch(() => {}))); }).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('portal-casa-') && k !== GUARDA).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate' && /\/portal\/(index\.html)?$/.test(u.pathname)) {
    e.respondWith((async () => {
      const c = await caches.open(GUARDA), velha = await c.match(PAGINA), rede = fetch(PAGINA, { cache: 'no-cache' }).then(r => { if (r.ok) e.waitUntil(c.put(PAGINA, r.clone())); return r; });
      if (!velha) return rede;
      e.waitUntil(rede.catch(() => {}));
      try { const r = await Promise.race([rede, new Promise(ok => setTimeout(() => ok(null), 4000))]); return r && r.ok ? r : velha; } catch (x) { return velha; }
    })());
  } else if (/\/icones\//.test(u.pathname)) e.respondWith(caches.open(GUARDA).then(c => c.match(e.request)).then(r => r || fetch(e.request)));
});
