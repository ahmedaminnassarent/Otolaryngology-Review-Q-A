/* Locked app. Every file on the server is encrypted; this worker decrypts it on the device after the
   password has been entered once, and keeps the saved copy for use with no internet. */
var APP = "Otolaryngology-Review-Q-A", KID = "e08defc8cc0d", KEY = "orlqa";
var CACHE = KEY + "-offline", FONTS = KEY + "-fonts", LOCK = KEY + "-lock", MARK = "orl-lock-screen";
var TYPES = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", json: "application/json; charset=utf-8", webmanifest: "application/manifest+json", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", webp: "image/webp", woff2: "font/woff2" };
var scope = self.registration.scope;

self.addEventListener("install", function (e) {
  self.skipWaiting();
  e.waitUntil(fetch(scope + "index.html", { cache: "no-store" }).then(function (r) { if (r.ok) return caches.open(LOCK).then(function (c) { return c.put(scope + "lock", r); }); }).catch(function () {}));
});
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener("message", function (e) {
  if (e.data === "lock?" && e.ports[0]) { keys = null; e.ports[0].postMessage(KID); }
});

/* the unlocked keys, kept by the lock screen in this device's own storage */
var keys = null;
function getKeys() {
  if (keys) return Promise.resolve(keys);
  return new Promise(function (res) {
    var q = indexedDB.open("orl-lock", 1);
    q.onupgradeneeded = function () { q.result.createObjectStore("k"); };
    q.onerror = function () { res(null); };
    q.onsuccess = function () {
      var db = q.result, g;
      try { g = db.transaction("k").objectStore("k").get("main"); } catch (x) { db.close(); res(null); return; }
      g.onsuccess = function () { db.close(); var v = g.result; if (v && v.kid === KID) keys = v; res(keys); };
      g.onerror = function () { db.close(); res(null); };
    };
  });
}

function pathOf(u) {
  var p = decodeURIComponent(u.pathname.slice(new URL(scope).pathname.length));
  return p === "" || p.charAt(p.length - 1) === "/" ? p + "index.html" : p;
}
/* one file from the server, decrypted. Gives null when it is missing or there is no internet. */
function secret(k, path, bust) {
  var te = new TextEncoder(), id = te.encode(APP + "/" + path);
  return crypto.subtle.sign("HMAC", k.mac, id).then(function (h) {
    var n = Array.prototype.map.call(new Uint8Array(h).slice(0, 16), function (b) { return (b + 256).toString(16).slice(1); }).join("");
    return fetch(scope + "d/" + n + ".bin" + (bust ? "?v=" + encodeURIComponent(bust) : ""), { cache: bust ? "no-store" : "no-cache" });
  }).then(function (r) {
    if (!r.ok) return null;
    return r.arrayBuffer().then(function (b) {
      var a = new Uint8Array(b);
      return crypto.subtle.decrypt({ name: "AES-GCM", iv: a.slice(0, 12), additionalData: id }, k.enc, a.slice(12));
    }).then(function (p) {
      var a = new Uint8Array(p), z = a[0] === 1, body = a.subarray(1);
      if (!z) return body;
      return new Response(new Blob([body]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    }).then(function (body) {
      return new Response(body, { headers: { "Content-Type": TYPES[path.split(".").pop()] || "application/octet-stream" } });
    });
  }).catch(function () { return null; });
}
function lockScreen() {
  return fetch(scope + "index.html", { cache: "no-cache" }).then(function (r) { if (!r.ok) throw 0; return r; }).catch(function () {
    return caches.open(LOCK).then(function (c) { return c.match(scope + "lock"); }).then(function (r) { return r || Response.error(); });
  });
}
/* the older, unlocked version of this app may have saved the lock screen in place of the first page */
function real(r) { return !r ? null : r.clone().text().then(function (t) { return t.indexOf(MARK) >= 0 ? null : r; }); }

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var u = new URL(req.url);
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
    e.respondWith(caches.open(FONTS).then(function (c) {
      return c.match(req, { ignoreVary: true }).then(function (hit) {
        return hit || fetch(req).then(function (r) { if (r && (r.ok || r.type === "opaque")) c.put(req, r.clone()); return r; });
      });
    }));
    return;
  }
  if (u.origin !== location.origin || u.href.indexOf(scope) !== 0) return;
  if (u.pathname.indexOf("/basic-sciences/") >= 0) return;   /* only a pointer to the separate Basic Sciences app */
  var nav = req.mode === "navigate", key = u.origin + u.pathname, off = u.searchParams.get("offv");
  e.respondWith(getKeys().then(function (k) {
    if (!k) return nav ? lockScreen() : caches.open(CACHE).then(function (c) { return c.match(key); }).then(function (r) { return r && off === null ? r : fetch(req); });
    var path = pathOf(u);
    if (off !== null) return secret(k, path, off || "1").then(function (r) { return r || Response.error(); });
    return caches.open(CACHE).then(function (c) {
      var saved = function () {
        return c.match(key).then(function (hit) { return hit || (key.charAt(key.length - 1) === "/" ? c.match(key + "index.html") : null); })
          .then(function (hit) { return nav && path === "index.html" ? real(hit) : hit; });
      };
      /* Pages, their text bundles and scripts: the newest copy while online; the saved copy when offline or when
         the network is slow. Pictures and fonts: the saved copy first. */
      if (!nav && !/(\.html|\.json|\.js|\/)$/.test(u.pathname))
        return saved().then(function (hit) { return hit || secret(k, path).then(function (r) { return r || fetch(req); }); });
      var net = secret(k, path).then(function (r) {
        if (!r) return null;
        c.put(key, r.clone()).catch(function () {});
        if (key.charAt(key.length - 1) === "/") c.put(key + "index.html", r.clone()).catch(function () {});
        return r;
      });
      var slow = new Promise(function (res) { setTimeout(function () { res("slow"); }, 4000); });
      return Promise.race([net, slow]).then(function (r) {
        if (r && r !== "slow") return r;
        return saved().then(function (hit) {
          return hit || net.then(function (r2) {
            if (r2) return r2;
            if (nav) return c.match(scope + "index.html").then(real).then(function (h) { return h || lockScreen(); });
            return Response.error();
          });
        });
      });
    });
  }));
});
