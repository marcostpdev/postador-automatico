/* Publix — service worker simples e seguro.
   - Precacheia SÓ o shell estático (página offline, manifest e ícones).
   - NUNCA cacheia /api/ nem páginas autenticadas: navegações são
     network-first (rede sempre; offline → página "Sem conexão") e todo o
     resto passa direto pela rede.
   - Cache versionado + skipWaiting/clients.claim: deploy novo aparece na
     hora, sem prender o usuário numa versão velha. */
const VERSION = "publix-v1";
const SHELL_CACHE = VERSION + "-shell";
const RUNTIME_CACHE = VERSION + "-runtime";
const OFFLINE_URL = "/offline.html";

const PRECACHE = [
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-192.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== SHELL_CACHE && k !== RUNTIME_CACHE)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

function isStaticAsset(url) {
  return url.pathname.startsWith("/_next/static/")
    || url.pathname.startsWith("/icons/")
    || url.pathname === "/manifest.webmanifest"
    || /\.(?:css|js|png|jpg|jpeg|gif|svg|webp|ico|woff2?)$/.test(url.pathname);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // API jamais passa pelo cache (dados e autenticação sempre ao vivo).
  if (url.pathname.startsWith("/api/")) return;

  // Navegações: rede primeiro; sem rede, mostra a página offline.
  // A resposta da rede NUNCA é gravada (páginas são autenticadas).
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() => caches.match(OFFLINE_URL))
    );
    return;
  }

  // Arquivos estáticos: cache primeiro (são versionados/hasheados),
  // com preenchimento do cache na primeira busca.
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(request).then((hit) => {
        if (hit) return hit;
        return fetch(request).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, copy));
          }
          return res;
        });
      })
    );
  }
  // Todo o resto: rede direta, sem interceptação.
});
