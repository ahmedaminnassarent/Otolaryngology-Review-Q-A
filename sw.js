/* Locked app. Every file on the server is encrypted; this worker decrypts it on the device after the
   password has been entered once, and keeps the saved copy for use with no internet. */
var APP = "Otolaryngology-Review-Q-A", KID = "e08defc8cc0d", KEY = "orlqa", VER = KID + "-3";
var CACHE = KEY + "-offline", FONTS = KEY + "-fonts", LOCK = KEY + "-lock", MARK = "orl-lock-screen";
var TYPES = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", json: "application/json; charset=utf-8", webmanifest: "application/manifest+json", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", webp: "image/webp", woff2: "font/woff2" };
var scope = self.registration.scope;

self.addEventListener("install", function (e) {
  self.skipWaiting();
  e.waitUntil(fetch(scope + "index.html", { cache: "no-store" }).then(function (r) { if (r.ok) return caches.open(LOCK).then(function (c) { return c.put(scope + "lock", r); }); }).catch(function () {}));
});
self.addEventListener("activate", function (e) {
  try { indexedDB.deleteDatabase("orl-lock"); } catch (x) {}          /* earlier versions kept the key on the device */
  e.waitUntil(caches.delete("orl-lock-key").catch(function () {}).then(function () { return self.clients.claim(); }));
});
/* The lock screen talks to this worker: {q:"test"} asks whether it can open the app; {q:"key", m:bytes} hands it the key. */
self.addEventListener("message", function (e) {
  var d = e.data, port = e.ports && e.ports[0];
  if (!port || !d || !d.q) return;
  if (d.q === "version") { port.postMessage({ v: VER }); return; }
  var job = d.q === "key" ? useRaw(d.m) : Promise.resolve();
  var run = job.then(selfTest).catch(function (x) { return "key " + x; }).then(function (r) { port.postMessage({ v: VER, r: r }); });
  if (e.waitUntil) e.waitUntil(run);
});
/* "ok", "nokey", or the reason it does not work */
function selfTest() {
  return getKeys().then(function (k) {
    if (!k) return "nokey";
    why = "";
    return secret(k, "index.html").then(function (r) {
      if (r) return "ok";
      return caches.open(CACHE).then(function (c) { return c.match(scope + "index.html"); }).then(real).then(function (h) { return h ? "ok" : why || "unknown"; });
    });
  });
}

/* The key is only in memory. The open page keeps it for as long as it is open, and hands it back when the
   browser has restarted this worker in the meantime. */
var keys = null, why = "", asking = null;
function useRaw(m) {
  return Promise.all([
    crypto.subtle.importKey("raw", m.slice(0, 32), { name: "AES-GCM" }, false, ["decrypt"]),
    crypto.subtle.importKey("raw", m.slice(32, 64), { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
  ]).then(function (k) { return (keys = { enc: k[0], mac: k[1] }); });
}
function getKeys() {
  if (keys) return Promise.resolve(keys);
  return asking || (asking = self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (cs) {
    return new Promise(function (res) {
      var left = cs.length; if (!left) return res(null);
      setTimeout(function () { res(null); }, 1200);
      cs.forEach(function (c) {
        var h = new MessageChannel();
        h.port1.onmessage = function (e) {
          if (e.data) res(useRaw(Uint8Array.from(atob(e.data), function (x) { return x.charCodeAt(0); }).buffer)); else if (!--left) res(null);
        };
        c.postMessage("orl-key?", [h.port2]);
      });
    });
  }).catch(function (x) { why = "ask " + x; return null; }).then(function (k) { asking = null; return k; }));
}
/* every page of the app gets the guard: it closes the app again when it was opened anew or left for a while */
var GUARD = "(function(){var K=\"orl-open\",AWAY=60000,S,D=document.documentElement;try{S=sessionStorage}catch(e){}\nfunction ok(){try{var v=JSON.parse(S.getItem(K));return v&&v.kid===\"e08defc8cc0d\"&&Date.now()-v.at<AWAY?v:null}catch(e){return null}}\nfunction lock(){D.style.display=\"none\";try{S.removeItem(K)}catch(e){}location.replace(location.pathname+\"?lock=\"+Date.now()+location.hash)}\nfunction tick(){var v=ok();if(!v){lock();return false}if(document.visibilityState===\"visible\"){v.at=Date.now();try{S.setItem(K,JSON.stringify(v))}catch(e){}}return true}\nif(!tick())return;\nS.removeItem(\"orl-lock-n\");if(/^\\?(r|lock)=/.test(location.search))history.replaceState(history.state,\"\",location.pathname+location.hash);\nvar gone=function(){var v=ok();if(v){v.at=Date.now();S.setItem(K,JSON.stringify(v))}};\ndocument.addEventListener(\"visibilitychange\",function(){document.visibilityState===\"visible\"?tick():gone()});\naddEventListener(\"pagehide\",gone);addEventListener(\"pageshow\",tick);addEventListener(\"focus\",tick);setInterval(tick,10000);\nvar W=navigator.serviceWorker;W.addEventListener(\"message\",function(e){if(e.data===\"orl-key?\"&&e.ports[0]){var v=ok();e.ports[0].postMessage(v?v.m:null)}});if(W.startMessages)W.startMessages()})();";
function dress(r) {
  if (!r || r.status !== 200 || !/html/.test(r.headers.get("Content-Type") || "")) return r;
  return r.text().then(function (t) {
    if (t.indexOf(MARK) < 0) t = t.replace("<head>", function () { return "<head><script>" + GUARD + "</scr" + "ipt>"; });
    return new Response(t, { headers: { "Content-Type": TYPES.html, "Cache-Control": "no-store" } });
  });
}

function pathOf(u) {
  var p = decodeURIComponent(u.pathname.slice(new URL(scope).pathname.length));
  return p === "" || p.charAt(p.length - 1) === "/" ? p + "index.html" : p;
}
(()=>{var f=Uint8Array,S=Uint16Array,gr=Int32Array,tr=new f([0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0,0,0,0]),er=new f([0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13,0,0]),yr=new f([16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15]),ir=function(r,n){for(var t=new S(31),a=0;a<31;++a)t[a]=n+=1<<r[a-1];for(var i=new gr(t[30]),a=1;a<30;++a)for(var c=t[a];c<t[a+1];++c)i[c]=c-t[a]<<5|a;return{b:t,r:i}},ar=ir(tr,2),or=ar.b,wr=ar.r;or[28]=258,wr[258]=28;var sr=ir(er,0),mr=sr.b,Zr=sr.r,Y=new S(32768);for(o=0;o<32768;++o)g=(o&43690)>>1|(o&21845)<<1,g=(g&52428)>>2|(g&13107)<<2,g=(g&61680)>>4|(g&3855)<<4,Y[o]=((g&65280)>>8|(g&255)<<8)>>1;var g,o,I=(function(r,n,t){for(var a=r.length,i=0,c=new S(n);i<a;++i)r[i]&&++c[r[i]-1];var y=new S(n);for(i=1;i<n;++i)y[i]=y[i-1]+c[i-1]<<1;var p;if(t){p=new S(1<<n);var z=15-n;for(i=0;i<a;++i)if(r[i])for(var U=i<<4|r[i],w=n-r[i],e=y[r[i]-1]++<<w,s=e|(1<<w)-1;e<=s;++e)p[Y[e]>>z]=U}else for(p=new S(a),i=0;i<a;++i)r[i]&&(p[i]=Y[y[r[i]-1]++]>>15-r[i]);return p}),Z=new f(288);for(o=0;o<144;++o)Z[o]=8;var o;for(o=144;o<256;++o)Z[o]=9;var o;for(o=256;o<280;++o)Z[o]=7;var o;for(o=280;o<288;++o)Z[o]=8;var o,fr=new f(32);for(o=0;o<32;++o)fr[o]=5;var o;var xr=I(Z,9,1);var zr=I(fr,5,1),k=function(r){for(var n=r[0],t=1;t<r.length;++t)r[t]>n&&(n=r[t]);return n},u=function(r,n,t){var a=n/8|0;return(r[a]|r[a+1]<<8)>>(n&7)&t},W=function(r,n){var t=n/8|0;return(r[t]|r[t+1]<<8|r[t+2]<<16)>>(n&7)},Ar=function(r){return(r+7)/8|0},Mr=function(r,n,t){return(n==null||n<0)&&(n=0),(t==null||t>r.length)&&(t=r.length),new f(r.subarray(n,t))};var Sr=["unexpected EOF","invalid block type","invalid length/literal","invalid distance","stream finished","no stream handler",,"no callback","invalid UTF-8 data","extra field too long","date not in range 1980-2099","filename too long","stream finishing","invalid zip data"],l=function(r,n,t){var a=new Error(n||Sr[r]);if(a.code=r,Error.captureStackTrace&&Error.captureStackTrace(a,l),!t)throw a;return a},Ur=function(r,n,t,a){var i=r.length,c=a?a.length:0;if(!i||n.f&&!n.l)return t||new f(0);var y=!t,p=y||n.i!=2,z=n.i;y&&(t=new f(i*3));var U=function(_){var rr=t.length;if(_>rr){var nr=new f(Math.max(rr*2,_));nr.set(t),t=nr}},w=n.f||0,e=n.p||0,s=n.b||0,x=n.l,B=n.d,F=n.m,D=n.n,G=i*8;do{if(!x){w=u(r,e,1);var O=u(r,e+1,3);if(e+=3,O)if(O==1)x=xr,B=zr,F=9,D=5;else if(O==2){var P=u(r,e,31)+257,j=u(r,e+10,15)+4,J=P+u(r,e+5,31)+1;e+=14;for(var T=new f(J),$=new f(19),h=0;h<j;++h)$[yr[h]]=u(r,e+h*3,7);e+=j*3;for(var K=k($),ur=(1<<K)-1,lr=I($,K,1),h=0;h<J;){var Q=lr[u(r,e,ur)];e+=Q&15;var v=Q>>4;if(v<16)T[h++]=v;else{var A=0,E=0;for(v==16?(E=3+u(r,e,3),e+=2,A=T[h-1]):v==17?(E=3+u(r,e,7),e+=3):v==18&&(E=11+u(r,e,127),e+=7);E--;)T[h++]=A}}var V=T.subarray(0,P),m=T.subarray(P);F=k(V),D=k(m),x=I(V,F,1),B=I(m,D,1)}else l(1);else{var v=Ar(e)+4,q=r[v-4]|r[v-3]<<8,L=v+q;if(L>i){z&&l(0);break}p&&U(s+q),t.set(r.subarray(v,L),s),n.b=s+=q,n.p=e=L*8,n.f=w;continue}if(e>G){z&&l(0);break}}p&&U(s+131072);for(var vr=(1<<F)-1,cr=(1<<D)-1,H=e;;H=e){var A=x[W(r,e)&vr],M=A>>4;if(e+=A&15,e>G){z&&l(0);break}if(A||l(2),M<256)t[s++]=M;else if(M==256){H=e,x=null;break}else{var X=M-254;if(M>264){var h=M-257,C=tr[h];X=u(r,e,(1<<C)-1)+or[h],e+=C}var N=B[W(r,e)&cr],R=N>>4;N||l(3),e+=N&15;var m=mr[R];if(R>3){var C=er[R];m+=W(r,e)&(1<<C)-1,e+=C}if(e>G){z&&l(0);break}p&&U(s+131072);var d=s+X;if(s<m){var b=c-m,pr=Math.min(m,d);for(b+s<0&&l(3);s<pr;++s)t[s]=a[b+s]}for(;s<d;++s)t[s]=t[s-m]}}n.l=x,n.p=H,n.b=s,n.f=w,x&&(w=1,n.m=F,n.d=B,n.n=D)}while(!w);return s!=t.length&&y?Mr(t,0,s):t.subarray(0,s)};var Fr=new f(0);var Dr=function(r){(r[0]!=31||r[1]!=139||r[2]!=8)&&l(6,"invalid gzip data");var n=r[3],t=10;n&4&&(t+=(r[10]|r[11]<<8)+2);for(var a=(n>>3&1)+(n>>4&1);a>0;a-=!r[t++]);return t+(n&2)},Tr=function(r){var n=r.length;return(r[n-4]|r[n-3]<<8|r[n-2]<<16|r[n-1]<<24)>>>0};function hr(r,n){var t=Dr(r);return t+8>r.length&&l(6,"invalid gzip data"),Ur(r.subarray(t,-8),{i:2},n&&n.out||new f(Tr(r)),n&&n.dictionary)}var Cr=typeof TextDecoder<"u"&&new TextDecoder,Ir=0;try{Cr.decode(Fr,{stream:!0}),Ir=1}catch{}self.gunzip=hr;})();
/* one file from the server, decrypted. Gives null when it is missing or there is no internet. */
function secret(k, path, bust) {
  var te = new TextEncoder(), id = te.encode(APP + "/" + path);
  return crypto.subtle.sign("HMAC", k.mac, id).then(function (h) {
    var n = Array.prototype.map.call(new Uint8Array(h).slice(0, 16), function (b) { return (b + 256).toString(16).slice(1); }).join("");
    return fetch(scope + "d/" + n + ".bin" + (bust ? "?v=" + encodeURIComponent(bust) : ""), { cache: bust ? "no-store" : "no-cache" });
  }).then(function (r) {
    if (!r.ok) { why = "server " + r.status; return null; }
    return r.arrayBuffer().then(function (b) {
      var a = new Uint8Array(b);
      return crypto.subtle.decrypt({ name: "AES-GCM", iv: a.slice(0, 12), additionalData: id }, k.enc, a.slice(12));
    }).then(function (p) {
      var a = new Uint8Array(p), body = a.slice(1);
      return a[0] === 1 ? gunzip(body) : body;
    }).then(function (body) {
      return new Response(body, { headers: { "Content-Type": TYPES[path.split(".").pop()] || "application/octet-stream" } });
    });
  }).catch(function (x) { why = "open " + x; return null; });
}
function lockScreen() {
  return fetch(scope + "index.html", { cache: "no-cache" }).then(function (r) {
    if (!r.ok) throw 0;
    var copy = r.clone(); caches.open(LOCK).then(function (c) { return c.put(scope + "lock", copy); }).catch(function () {});   /* also right with no internet, after a password change */
    return r;
  }).catch(function () {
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
  if (nav && /^\?lock=/.test(u.search)) { e.respondWith(lockScreen()); return; }
  var answer = getKeys().then(function (k) {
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
  });
  e.respondWith(nav ? answer.then(dress) : answer);
});
