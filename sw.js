const CACHE_NAME = "ukmppd-cbt-v11";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./manifest.json",
  "./data/packs_bundle.js",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/logo-light.png",
  "./icons/logo-dark.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  // Jangan pernah cache endpoint /api/* agar semua perangkat selalu menerima data soal terbaru
  try {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) return;
  } catch (e) {}

  // Network-first strategy: selalu ambil versi terbaru jika terhubung, fallback cache saat offline
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && req.url.startsWith(self.location.origin)) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
