/* Plate and Pantry service worker: lets the site open offline and install as an app.
   Pages load from the network first, so a new deploy shows up right away; the cached copy is only used offline.
   Icons, fonts and the manifest are served from the cache. USDA food search (/api/) always goes to the network. */
var CACHE = "pp-v1";
var SHELL = ["/", "/manifest.webmanifest", "/icons/icon.svg", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png",
  "/fonts/bricolage-grotesque.woff2", "/fonts/source-sans-3.woff2", "/fonts/atkinson-hyperlegible-400.woff2", "/fonts/atkinson-hyperlegible-700.woff2"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.indexOf("/api/") === 0) return;

  /* The page itself: network first, then the saved copy when offline. */
  if (req.mode === "navigate" || url.pathname === "/" || url.pathname === "/index.html") {
    var net = fetch(req).then(function (res) {
      if (res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put("/", copy); }); }
      return res;
    });
    var offline = function () {
      return caches.match("/").then(function (r) { return r || new Response("You're offline.", { status: 503, headers: { "Content-Type": "text/plain" } }); });
    };
    /* On a very slow connection, use the saved copy after 6 seconds instead of waiting forever. */
    var slow = new Promise(function (resolve) {
      setTimeout(function () { caches.match("/").then(function (r) { if (r) resolve(r); }); }, 6000);
    });
    e.respondWith(Promise.race([net.catch(offline), slow]));
    return;
  }

  /* Everything else on this site (icons, manifest): cache first, then network. */
  e.respondWith(caches.match(req).then(function (hit) {
    return hit || fetch(req).then(function (res) {
      if (res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    });
  }));
});
