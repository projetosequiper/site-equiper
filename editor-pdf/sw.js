/*
 * Editor de PDF · Equiper — service worker
 *
 * Faz o programa abrir sem internet depois da primeira visita.
 *  - Página e arquivos pequenos: tenta a rede primeiro (para pegar a versão nova) e,
 *    sem rede, usa a cópia guardada.
 *  - Motor de PDF (arquivos grandes, que não mudam): usa a cópia guardada; quem guarda
 *    é a própria página, na primeira abertura.
 */
const SHELL = "eqp-pdf-shell-v4";
const ENGINE_PREFIX = "eqp-pdf-engine-";
const ENGINE_FILES = ["mupdf.js", "mupdf-wasm.js", "mupdf-wasm.wasm"];
const SHELL_FILES = [
  "./",
  "manifest.json",
  "brand/mark.png",
  "brand/logo.jpg",
  "icons/favicon.ico",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "fonts/figtree-latin.woff2",
  "fonts/barlow-sc-500.woff2",
  "fonts/barlow-sc-600.woff2",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL).then((c) => c.addAll(SHELL_FILES)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith("eqp-pdf-shell-") && key !== SHELL) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

function isEngineFile(url) {
  return ENGINE_FILES.some((f) => url.pathname.endsWith("/" + f));
}

async function fromEngineCache(request) {
  for (const key of await caches.keys()) {
    if (!key.startsWith(ENGINE_PREFIX)) continue;
    const hit = await (await caches.open(key)).match(request, { ignoreSearch: true });
    if (hit) return hit;
  }
  return fetch(request);
}

async function networkFirst(request, isPage) {
  const cache = await caches.open(SHELL);
  const key = isPage ? "./" : request;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    const fresh = await fetch(request, { signal: ctrl.signal, cache: "no-cache" });
    clearTimeout(timer);
    if (fresh && fresh.ok) cache.put(key, fresh.clone());
    return fresh;
  } catch (err) {
    const hit = await cache.match(key, { ignoreSearch: true });
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  if (isEngineFile(url)) { event.respondWith(fromEngineCache(req)); return; }
  const isPage = req.mode === "navigate" || url.pathname.endsWith("/") || url.pathname.endsWith("/index.html");
  event.respondWith(networkFirst(req, isPage));
});

// A página pede para baixar de novo tudo o que fica guardado (botão Atualizar).
self.addEventListener("message", (event) => {
  if (!event.data || event.data.t !== "refresh") return;
  event.waitUntil((async () => {
    let ok = true;
    const cache = await caches.open(SHELL);
    for (const f of SHELL_FILES) {
      try {
        const r = await fetch(f, { cache: "reload" });
        if (r.ok) await cache.put(f === "./" ? "./" : f, r); else ok = false;
      } catch (e) { ok = false; }
    }
    if (event.source) event.source.postMessage({ t: "refreshed", ok });
  })());
});
