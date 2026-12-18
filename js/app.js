/* Energy Passport: employee app (static site, no login: personal link or code). */
(function () {
  "use strict";
  var cfg = window.APP_CONFIG || {}, t = I18N.t, EP = window.EP;

  var ICONS = {
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    car: '<path d="M5 16h14v-4.5L17 7H7l-2 4.5V16zM5 11.5h14M7 16v3M17 16v3"/><circle cx="8.5" cy="13.5" r=".6"/><circle cx="15.5" cy="13.5" r=".6"/>',
    play: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5v5l4.5-2.5z"/>',
    match: '<circle cx="9" cy="12" r="5"/><circle cx="15" cy="12" r="5"/>',
    heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
    coin: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 9.5v5M10.5 11h2.2a1 1 0 0 1 0 2H10.5"/>',
    home: '<path d="M3 11l9-8 9 8M5 10v10h14V10"/>',
    route: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    link: '<path d="M8 16L16 8M9 8h7v7"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4"/>',
    grip: '<circle cx="9" cy="6" r="1.3"/><circle cx="15" cy="6" r="1.3"/><circle cx="9" cy="12" r="1.3"/><circle cx="15" cy="12" r="1.3"/><circle cx="9" cy="18" r="1.3"/><circle cx="15" cy="18" r="1.3"/>'
  };
  function ic(n, s) { s = s || 20; return '<svg class="ic" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || "") + '</svg>'; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function safeUrl(u) { return typeof u === "string" && u.indexOf("https://") === 0 ? u : null; }
  function initials(n) { return String(n || "?").split(" ").map(function (x) { return x[0]; }).join("").slice(0, 2).toUpperCase(); }

  var S = { token: null, data: null, tab: "home", editing: false, draft: null, step: 0, order: [1, 2, 3], dirty: false, busy: false, loginErr: "", loading: true, toast: "" };
  var sb = null, root = document.getElementById("root");

  if (cfg.DEMO) sb = window.createDemoClient();
  else if (window.supabase && cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) {
    sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  }

  /* ---------- token: personal link (#code) or typed code ---------- */
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function readToken() {
    var h = (location.hash || "").replace(/^#/, "");
    if (h.indexOf("c=") === 0 || h.indexOf("b=") === 0) h = h.slice(2);
    var q = (location.search.match(/[?&]c=([A-Za-z0-9-]+)/) || [])[1] || "";
    h = (h || q).trim().toLowerCase();
    if (/^[a-z0-9-]{3,64}$/.test(h)) {
      lsSet("ep_token", h);
      // Keep the code in the address as ?c=... so "Add to Home Screen" saves a link that opens already signed in
      try { history.replaceState(null, "", location.pathname + "?c=" + h); } catch (e) {}
      return h;
    }
    return lsGet("ep_token");
  }

  /* ---------- data ---------- */
  function load() {
    if (!sb) { S.loading = false; S.loginErr = "config"; return render(); }
    return sb.rpc("app_state", { p_token: S.token }).then(function (r) {
      S.loading = false;
      if (r.error || !r.data || r.data.error) {
        if (r.data && r.data.error === "invalid") { S.token = null; lsSet("ep_token", null); S.loginErr = "invalid"; }
        else S.loginErr = "error";
        S.data = null;
      } else { S.data = r.data; S.loginErr = ""; syncOrder(); }
      render();
    }, function () { S.loading = false; S.loginErr = "error"; render(); });
  }
  function syncOrder() {
    var ids = S.data.slots.map(function (s) { return s.id; });
    var saved = (S.data.ranking || []).filter(function (x) { return ids.indexOf(x) >= 0; });
    S.order = saved.length === ids.length ? saved : ids.slice();
    S.dirty = false;
  }
  function toast(msg) { S.toast = msg; render(); setTimeout(function () { if (S.toast === msg) { S.toast = ""; render(); } }, 2800); }
  function rpcErr(e) { toast(e && e.message === "closed" ? t("closedError") : e && e.message === "visit_first" ? t("visitFirst") : t("error")); return load(); }

  /* ---------- shared view bits ---------- */
  function swirl() { var d = "M-10 110 C80 20 260 10 390 62 C480 98 450 142 340 130 C230 116 120 40 230 24 C330 10 440 60 500 30"; return '<svg class="swirl" viewBox="0 0 480 150" preserveAspectRatio="none" aria-hidden="true"><path class="base" pathLength="1000" d="' + d + '"/><path class="comet" pathLength="1000" d="' + d + '"/></svg>'; }
  function firstName(me) { return ((me && me.first_name) || (me && me.name) || "").trim().split(" ")[0]; }
  function hero(big, hi) { return '<div class="hero ' + (big ? "big" : "") + '">' + swirl() + '<div class="in"><div class="brand">Be-One</div><h1 class="display">Feel the<br>Energy</h1>' + (hi ? '<div class="hi">' + esc(hi) + '</div>' : "") + '</div></div>'; }
  function langs() { return ""; }
  function lab(o) { return esc(I18N.pick(o)); }

  /* ---------- login ---------- */
  function viewLogin() {
    var msg = S.loginErr === "invalid" ? t("invalidCode") : S.loginErr ? t("error") : "";
    var demo = "";
    if (cfg.DEMO) demo = '<p class="eyebrow" style="text-align:center;margin-top:26px">Demo</p><div class="tools" style="justify-content:center">' +
      DEMO.people.map(function (p) { return '<button class="ghost sm" data-code="' + p[0] + '">' + esc(p[1]) + '</button>'; }).join("") + '</div>';
    return hero(true) + '<main style="margin-top:-6px"><p class="muted" style="text-align:center">' + t("loginText") + '</p>' +
      '<input type="text" id="codeIn" placeholder="' + esc(t("codePlaceholder")) + '" autocomplete="off" autocapitalize="off" spellcheck="false">' +
      '<div class="err">' + esc(msg) + '</div><button id="goBtn" class="block">' + t("open") + '</button>' + demo + '</main>';
  }

  /* ---------- home ---------- */
  function statusPill(kind) { return kind === "done" ? '<span class="pill ok">' + ic("check", 12) + ' ' + t("statusDone") + '</span>' : kind === "todo" ? '<span class="pill now">' + t("statusTodo") + '</span>' : '<span class="pill dim">' + t("statusClosed") + '</span>'; }
  function infoCard(icon, tab, title) { return '<button class="card infocard" data-go="' + tab + '" style="display:flex;width:100%;text-align:left;align-items:center;gap:14px;background:var(--card,transparent);color:inherit"><div class="iconbox">' + ic(icon, 20) + '</div><div style="flex:1"><h3 style="margin:0">' + esc(title) + '</h3></div>' + ic("link", 14) + '</button>'; }
  function soonCard(icon, title, text) { return '<div class="card soon" aria-disabled="true"><div class="row"><div class="iconbox">' + ic("lock", 18) + '</div><div style="flex:1"><h3>' + esc(title) + '</h3><div class="muted">' + esc(text) + '</div></div></div></div>'; }

  function matchResultCard(d) {
    var ms = d.matches || [];
    if (!EP.isComplete(d.profile)) return '<div class="card"><div class="muted">' + t("noAnswers") + '</div></div>';
    if (!ms.length) return '<div class="card"><div class="muted">' + t("noMatch") + '</div></div>';
    return '<div class="eyebrow" style="margin:4px 0 10px">' + t(ms.length > 1 ? "yourMatches" : "yourMatch") + '</div>' + ms.map(personCard).join("");
  }
  function personCard(m) {
    var li = safeUrl(m.linkedin), shared = (m.shared || []).filter(function (k) { return EP.LABELS[k]; });
    var sp = safeUrl(m.speakap || cfg.SPEAKAP_URL), msg = "";
    if (m.email && m.pid) {
      if (S.spk === m.pid) msg = '<div style="margin-top:16px"><div class="muted" style="margin-bottom:8px">' + t("spkIntro") + '</div><textarea id="spkText" maxlength="280" rows="3" placeholder="' + esc(t("spkPlaceholder")) + '" style="width:100%"></textarea>' +
        '<div style="display:flex;gap:10px;margin-top:10px"><button class="btn" data-spksend="' + esc(m.pid) + '" data-mail="' + esc(m.email) + '" data-first="' + esc(m.first_name || (m.name || "").split(" ").slice(-1)[0]) + '">' + t("spkSend") + '</button><button class="btn ghost" data-spkcancel="1">' + t("cancel") + '</button></div><button class="btn ghost" style="display:block;width:100%;margin-top:10px" data-spkcopy="1" data-first="' + esc(m.first_name || (m.name || "").split(" ").slice(-1)[0]) + '">' + t("spkCopy") + '</button><div class="muted" style="margin-top:10px;font-size:13px">' + t("spkAddr") + ' ' + esc(m.email) + '</div></div>';
      else msg = '<button class="btn" style="display:block;width:100%;margin-top:16px" data-spk="' + esc(m.pid) + '">' + t("speakapBtn") + '</button>';
    } else if (sp) msg = '<a class="btn" style="display:block;text-align:center;margin-top:16px" href="' + esc(sp) + '" target="_blank" rel="noopener noreferrer">' + t("speakapBtn") + '</a>';
    return '<div class="card formcard"><div class="person"><div class="av">' + esc(initials(m.name)) + '</div><div style="flex:1"><b>' + esc(m.name) + '</b><div class="muted">' + esc(m.role || "") + '</div></div>' +
      (li ? '<a class="btn ghost sm" href="' + esc(li) + '" target="_blank" rel="noopener noreferrer">' + t("viewLinkedIn") + ' ' + ic("link", 13) + '</a>' : '') + '</div>' + msg +
      (shared.length ? '<div class="eyebrow" style="margin:16px 0 8px">' + t("inCommon") + '</div><div class="tags">' + shared.map(function (k) { return '<span class="tag s">' + lab(EP.LABELS[k]) + '</span>'; }).join("") + '</div>' : '') + '</div>';
  }


  /* ---------- push notifications ---------- */
  function b64u(s) { var p = "=".repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")), o = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) o[i] = r.charCodeAt(i); return o; }
  function pushSupport() {
    var base = !!(cfg.VAPID_PUBLIC_KEY && sb && sb.functions);
    if (!base) return { show: false };
    var ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    var standalone = window.navigator.standalone === true || (window.matchMedia && matchMedia("(display-mode: standalone)").matches);
    if (ios && !standalone) return { show: true, needInstall: true };
    var ok = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    return { show: ok, denied: ok && Notification.permission === "denied", on: ok && Notification.permission === "granted" && lsGet("ep_push") === "1" };
  }
  function setManifest(token) {
    // iPhone needs a web app manifest for notifications. It carries this person's own link, so the home-screen app opens signed in.
    try {
      if (!token || document.querySelector('link[rel="manifest"]')) return;
      var base = location.origin + location.pathname.replace(/[^\/]*$/, "");
      var m = { name: "Energy Passport", short_name: "Energy", start_url: base + "?c=" + token, scope: base, display: "standalone", background_color: "#0A0402", theme_color: "#0A0402",
        icons: [{ src: base + "icons/icon-192.png", sizes: "192x192", type: "image/png" }, { src: base + "icons/icon-512.png", sizes: "512x512", type: "image/png" }] };
      var l = document.createElement("link"); l.rel = "manifest"; l.href = URL.createObjectURL(new Blob([JSON.stringify(m)], { type: "application/manifest+json" })); document.head.appendChild(l);
    } catch (e) {}
  }
  function pushCard() {
    var P = pushSupport(); if (!P.show) return "";
    var on = S.pushOn || P.on, body;
    if (on) body = '<div class="muted">' + t("pushOn") + '</div>';
    else if (P.needInstall) body = '<div class="muted">' + t("pushInstall") + '</div>';
    else if (P.denied) body = '<div class="muted">' + t("pushDenied") + '</div>';
    else body = '<div class="muted" style="margin-bottom:14px">' + t("pushText") + '</div><button class="block" data-push' + (S.busy ? " disabled" : "") + '>' + t("pushBtn") + '</button>';
    return '<div class="card formcard"><div class="top"><div class="iconbox">' + ic("bell", 22) + '</div>' + (on ? statusPill("done") : "") + '</div><h3>' + t("pushTitle") + '</h3>' + body + '</div>';
  }
  function enablePush() {
    if (S.busy || !("Notification" in window)) return;
    var asked = Notification.requestPermission();          // must be called straight from the tap
    S.busy = true; render();
    var fin = function (ok, key) { S.busy = false; if (ok) { S.pushOn = true; lsSet("ep_push", "1"); toast(t("pushDone")); } else { toast(t(key || "pushErr")); } };
    Promise.resolve(asked).then(function (perm) {
      if (perm !== "granted") return fin(false, "pushDenied");
      return navigator.serviceWorker.register("sw.js").then(function () { return navigator.serviceWorker.ready; }).then(function (reg) {
        return reg.pushManager.getSubscription().then(function (old) { return old || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(cfg.VAPID_PUBLIC_KEY) }); });
      }).then(function (sub) { return sb.rpc("save_push_sub", { p_token: S.token, p_sub: sub.toJSON() }); })
        .then(function (r) { fin(!r.error && r.data === true); });
    }).catch(function () { fin(false); });
  }

  function viewHome() {
    var d = S.data, f = d.features, done = EP.isComplete(d.profile), ranked = !!(d.ranking && d.ranking.length);
    var out = hero(false, t("hello", { name: firstName(d.me) })) + '<main>';
    out += ticketCard(d);
    out += pushCard();
    out += '<h2 class="sec">' + t("todo") + '</h2>';
    var locked = f.visit_form && !ranked && !done;      // the Be-One time comes first
    var vk = ranked ? "done" : f.visit_form ? "todo" : "closed";
    out += '<div class="card formcard"><div class="top"><div class="iconbox">' + ic("route", 22) + '</div>' + statusPill(vk) + '</div><h3>' + t("cardVisitTitle") + '</h3><div class="muted" style="margin-bottom:14px">' + t("cardVisitText") + '</div>' +
      (f.visit_form ? '<button class="' + (ranked ? "ghost " : "") + 'block" data-go="visit">' + t(ranked ? "change" : "choose") + '</button>' : '') + '</div>';
    var mk = done ? "done" : f.match_form ? "todo" : "closed";
    out += '<div class="card formcard"><div class="top"><div class="iconbox">' + ic(locked ? "lock" : "match", 22) + '</div>' + (locked ? "" : statusPill(mk)) + '</div><h3>' + t("cardMatchTitle") + '</h3><div class="muted" style="margin-bottom:14px">' + t(locked ? "lockedMatch" : "cardMatchText") + '</div>' +
      (locked ? '<button class="ghost block" data-go="visit">' + t("lockedBtn") + '</button>' : f.match_form ? '<button class="' + (done ? "ghost " : "") + 'block" data-go="match">' + t(done ? "edit" : "start") + '</button>' : '') + '</div>';

    var results = "";
    if (f.match_result) results += matchResultCard(d);
    if (f.visit_result) results += visitResultCard(d);
    if (results) out += '<h2 class="sec">' + t("yourMatch") + ' &amp; ' + t("yourVisit") + '</h2>' + results;

    out += '<h2 class="sec">' + t("soon") + '</h2>';
    if (!f.match_result) out += soonCard("match", t("soonMatch"), t("soonMatchText"));
    if (!f.visit_result) out += soonCard("route", t("soonVisit"), t("soonVisitText"));
    if (f.show_info) out = out.replace('<h2 class="sec">' + t("soon") + '</h2>', '<h2 class="sec">' + t("infoTitle") + '</h2>' + infoCard("clock", "programme", t("progTitle")) + infoCard("grid", "corners", t("cornersTitle")) + '<h2 class="sec">' + t("soon") + '</h2>');
    else out += soonCard("clock", t("soonProgramme"), t("soonProgrammeText")) + soonCard("grid", t("soonCorners"), t("soonCornersText"));
    if (cfg.DEMO) out += demoPanel();
    return out + '</main>';
  }

  /* ---------- programme, corners, floor plan (admin switch: features.show_info) ---------- */
  function ltxt(o) { return o ? (o[I18N.lang] || o.en || "") : ""; }
  function mins(hm) { var m = /(\d{1,2})[:.](\d{2})/.exec(hm || ""); return m ? (+m[1]) * 60 + (+m[2]) : null; }
  function progItems() {
    var C = window.EP_CONTENT || { programme: [] }, d = S.data, items = C.programme.map(function (p) { return { s: mins(p.start), e: mins(p.end), title: ltxt(p.title) }; });
    var pending = true;
    if (d && d.features && d.features.visit_result && d.visit) {
      var m = /(\d{1,2}[:.]\d{2})\D+(\d{1,2}[:.]\d{2})/.exec(d.visit.label || "");
      if (m) { items.push({ s: mins(m[1]), e: mins(m[2]), title: t("progVisit") + (d.group ? " · " + d.group : ""), mine: true }); pending = false; }
    }
    items = items.filter(function (x) { return x.s !== null; }).sort(function (x, y) { return x.s - y.s; });
    items.forEach(function (x, i) { if (x.e === null) x.e = items[i + 1] ? items[i + 1].s : x.s + 60; });
    return { items: items, pending: pending };
  }
  function progNow() {
    var C = window.EP_CONTENT || {}, n = new Date(), mm = n.getHours() * 60 + n.getMinutes();
    if (C.date) { var today = n.getFullYear() + "-" + ("0" + (n.getMonth() + 1)).slice(-2) + "-" + ("0" + n.getDate()).slice(-2); if (today < C.date) return -1; if (today > C.date) return 99999; }
    return mm;
  }
  function viewProgramme() {
    var P = progItems(), now = progNow(), st = function (x) { return now < x.s ? "next" : now >= x.e ? "done" : "now"; };
    var cur = P.items.filter(function (x) { return st(x) === "now"; });
    var nextOne = P.items.filter(function (x) { return st(x) === "next"; })[0];
    var out = '<h1 class="sec" style="margin-top:8px">' + t("progTitle") + '</h1>';
    out += '<div class="card formcard"><div class="eyebrow">' + t("progNow") + '</div>' + (cur.length ? cur.map(function (x) { return '<div class="bigslot" style="font-size:22px">' + esc(x.title) + '</div>'; }).join("") : '<div class="muted">' + t("progNothing") + '</div>') +
      (nextOne ? '<div class="muted" style="margin-top:10px">' + t("progNext") + ': <b>' + esc(nextOne.title) + '</b> · ' + pad(Math.floor(nextOne.s / 60)) + ':' + pad(nextOne.s % 60) + '</div>' : '') + '</div>';
    out += '<div class="card">' + P.items.map(function (x) {
      var k = st(x), col = k === "now" ? "var(--amb)" : "inherit";
      return '<div class="row" style="padding:10px 0;border-bottom:1px solid var(--line);align-items:baseline;opacity:' + (k === "done" ? ".45" : "1") + '"><b style="min-width:92px;color:var(--amb)">' + pad(Math.floor(x.s / 60)) + ':' + pad(x.s % 60) + ' – ' + pad(Math.floor(x.e / 60) % 24) + ':' + pad(x.e % 60) + '</b><span style="flex:1;color:' + col + '">' + esc(x.title) + '</span>' +
        (k === "now" ? '<span class="pill now">' + t("progNow") + '</span>' : k === "done" ? '<span class="muted" style="font-size:12px">' + t("progDone") + '</span>' : '') + '</div>';
    }).join("") + '</div>' + (P.pending ? '<div class="muted" style="font-size:13px">' + t("progVisitPending") + '</div>' : '') + '<div class="muted" style="font-size:12px;margin-top:8px">' + t("progLive") + '</div>';
    return out;
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  setInterval(function () { if (S.data && S.tab === "programme" && !document.hidden) { var y = window.scrollY; render(); window.scrollTo(0, y); } }, 30000);
  function floorSvg() {
    var rooms = EP.STEPS.map(function (s, i) { var x = 20 + (i % 3) * 150, y = 20 + Math.floor(i / 3) * 110; return '<rect x="' + x + '" y="' + y + '" width="130" height="90" rx="10" fill="none" stroke="currentColor" stroke-opacity=".6"/><text x="' + (x + 65) + '" y="' + (y + 50) + '" text-anchor="middle" fill="currentColor" font-size="13">' + esc(ltxt(s.title)) + '</text>'; }).join("");
    return '<svg viewBox="0 0 480 260" width="100%" role="img" aria-label="' + esc(t("floorTitle")) + '">' + rooms +
      '<rect x="320" y="130" width="140" height="70" rx="10" fill="none" stroke="var(--amb)"/><text x="390" y="170" text-anchor="middle" fill="var(--amb)" font-size="13">' + esc(t("beoneArea")) + '</text>' +
      '<rect x="20" y="236" width="110" height="18" rx="6" fill="none" stroke="currentColor" stroke-opacity=".4"/><text x="75" y="249" text-anchor="middle" fill="currentColor" font-size="11">' + esc(t("entrance")) + '</text></svg>';
  }
  function viewCorners() {
    var C = window.EP_CONTENT || { corners: {} };
    var plan = C.floorplanImage ? '<img src="' + esc(C.floorplanImage) + '" alt="' + esc(t("floorTitle")) + '" style="width:100%;border-radius:12px">' : floorSvg() + '<div class="muted" style="margin-top:8px;font-size:12px">' + t("floorNote") + '</div>';
    return '<h1 class="sec" style="margin-top:8px">' + t("cornersTitle") + '</h1><div class="card">' + plan + '</div>' +
      EP.STEPS.map(function (s) { return '<div class="card"><div class="row" style="align-items:center"><div class="iconbox">' + ic(s.icon, 20) + '</div><div style="flex:1"><h3 style="margin:0 0 4px;font-size:15px">' + esc(ltxt(s.title)) + '</h3><div class="muted">' + esc(ltxt((C.corners || {})[s.id])) + '</div></div></div></div>'; }).join("");
  }
  function ticketCard(d) {
    if (!window.EPQR || !S.token) return "";
    var base = (cfg.APP_URL || (location.origin + location.pathname)).replace(/#.*$/, "");
    return '<div class="card ticket"><div class="qr" role="img" aria-label="QR">' + window.EPQR.svg(base + "#" + S.token, { margin: 1 }) + '</div><div class="tinfo"><div class="eyebrow">' + t("ticketTitle") + '</div><h3>' + esc(firstName(d.me)) + '</h3><div class="muted">' + t("ticketText") + '</div></div></div>';
  }
  function demoPanel() {
    var f = DEMO.features();
    return '<details class="demo" open><summary>' + t("demoTitle") + '</summary><div class="tools">' +
      '<button class="ghost sm" data-demo="match_result">' + t("demoMatch") + ': ' + (f.match_result ? "on" : "off") + '</button>' +
      '<button class="ghost sm" data-demo="visit_result">' + t("demoVisit") + ': ' + (f.visit_result ? "on" : "off") + '</button>' +
      '<button class="ghost sm" data-demo="show_info">Info: ' + (f.show_info ? "on" : "off") + '</button>' +
      '<button class="ghost sm" data-demo="reset">' + t("demoReset") + '</button></div></details>';
  }

  /* ---------- Energy Twin form (one step per corner) ---------- */
  function draftKey() { return "ep_draft_" + S.token; }
  function saveDraft() { try { lsSet(draftKey(), JSON.stringify({ d: S.draft, step: S.step })); } catch (e) {} }
  function clearDraft() { lsSet(draftKey(), null); }
  function startWizard() {
    var saved = null; try { saved = JSON.parse(lsGet(draftKey()) || "null"); } catch (e) {}
    S.draft = EP.sanitize((saved && saved.d) || S.data.profile || {});
    S.step = saved && saved.step >= 0 && saved.step < EP.STEPS.length ? saved.step : 0; S.editing = true;
  }
  function viewWizard() {
    var d = S.draft, i = S.step, st = EP.STEPS[i], last = i === EP.STEPS.length - 1, ok = d[st.key].length > 0;
    var prog = '<div class="steps">' + EP.STEPS.map(function (s, j) { return '<div class="stp ' + (j < i ? "done" : j === i ? "cur" : "") + '"' + (j < i ? ' role="button" tabindex="0" data-goto="' + j + '"' : '') + '>' + ic(j < i ? "check" : s.icon, 16) + '</div>'; }).join('<span class="stl"></span>') + '</div>';
    var out = '<h2 class="sec" style="margin-top:6px">' + t("matchTitle") + '</h2>';
    if (i === 0) out += '<p class="muted">' + t("matchIntro") + '</p>';
    out += prog + '<div class="card"><div class="eyebrow" style="color:var(--amb)">' + lab(st.title) + ' &nbsp;·&nbsp; ' + t("questionOf", { n: i + 1, total: EP.STEPS.length }) + '</div>' +
      '<h3 style="font-size:17px;font-weight:500;line-height:1.4;margin:12px 0 16px">' + lab(st.q) + '</h3><div class="muted" style="margin:-8px 0 12px">' + t("pickAll") + '</div>' +
      '<div class="tags">' + st.opts.map(function (o) { return '<button class="tag ' + (d[st.key].indexOf(o.k) >= 0 ? "on" : "") + '" data-opt="' + o.k + '">' + lab(o) + '</button>'; }).join("") + '</div></div>';
    out += '<div style="display:flex;gap:10px"><button class="ghost" data-back="1">' + t("back") + '</button>' +
      (last ? '<button class="block" data-send="1" ' + (ok && !S.busy ? "" : "disabled") + '>' + t(S.busy ? "saving" : "send") + '</button>' : '<button class="block" data-next="1" ' + (ok ? "" : "disabled") + '>' + t("next") + '</button>') + '</div>';
    return out;
  }
  function viewMatch() {
    var d = S.data, f = d.features, done = EP.isComplete(d.profile);
    if (f.visit_form && !(d.ranking && d.ranking.length) && !done) return '<h2 class="sec" style="margin-top:6px">' + t("matchTitle") + '</h2><div class="card formcard"><div class="row"><div class="iconbox">' + ic("lock", 20) + '</div><div style="flex:1" class="muted">' + t("lockedMatch") + '</div></div><button class="block" style="margin-top:14px" data-go="visit">' + t("lockedBtn") + '</button></div>';
    if (S.editing || (!done && f.match_form)) { if (!S.draft) startWizard(); return viewWizard(); }
    var out = '<h2 class="sec" style="margin-top:6px">' + t("matchTitle") + '</h2>';
    if (!done) return out + '<div class="card"><div class="muted">' + t("closedMatch") + '</div></div>';
    if (f.match_result) return out + matchResultCard(d);
    out += '<div class="card formcard"><div class="row"><div class="iconbox">' + ic("check", 20) + '</div><div style="flex:1"><h3 style="margin:0 0 6px;font-size:16px;font-weight:500">' + t("thanks") + '</h3><div class="muted">' + t("thanksText") + '</div></div></div>' +
      (f.match_form ? '<button class="ghost block" style="margin-top:14px" data-edit="1">' + ic("edit", 14) + ' ' + t("editAnswers") + '</button>' : '') + '</div>';
    return out + soonCard("match", t("soonMatch"), t("soonMatchText"));
  }

  /* ---------- Be-One visit: rank the time slots ---------- */
  function slotById(id) { return S.data.slots.filter(function (s) { return s.id === id; })[0]; }
  function visitResultCard(d) {
    if (!d.visit) return '<div class="card"><div class="muted">' + t("visitPending") + '</div></div>';
    return '<div class="card formcard"><div class="eyebrow">' + t("yourSlot") + '</div><div class="bigslot">' + esc(d.visit.label) + '</div><div class="muted">' + t("option", { n: d.visit.id }) + '</div>' +
      (d.group ? '<div class="eyebrow" style="margin-top:14px">' + t("yourGroup") + '</div><div style="font-size:18px;font-weight:300;letter-spacing:.04em">' + esc(d.group) + '</div>' : '') + '</div>';
  }
  function viewVisit() {
    var d = S.data, f = d.features, ranked = !!(d.ranking && d.ranking.length);
    var out = '<h2 class="sec" style="margin-top:6px">' + t("visitTitle") + '</h2>';
    if (f.visit_result) return out + visitResultCard(d);
    if (!f.visit_form && !ranked) return out + '<div class="card"><div class="muted">' + t("closedVisit") + '</div></div>';
    out += '<p class="muted">' + t("visitIntro") + '</p><div id="rank">' + S.order.map(function (id, idx) {
      var s = slotById(id);
      return '<div class="rrow" data-id="' + id + '"><select data-rank="' + id + '" aria-label="' + esc(t("rankLabel")) + '" ' + (f.visit_form ? "" : "disabled") + '>' +
        S.order.map(function (_, n) { return '<option value="' + (n + 1) + '"' + (n === idx ? " selected" : "") + '>' + (n + 1) + '</option>'; }).join("") + '</select>' +
        '<div class="lab"><small>' + t("option", { n: id }) + '</small>' + esc(s ? s.label : "") + '</div>' + (f.visit_form ? '<span class="grip" data-grip="' + id + '">' + ic("grip", 20) + '</span>' : '') + '</div>';
    }).join("") + '</div><div class="muted" style="margin:-2px 0 14px;font-size:11px">' + t("dragHint") + '</div>';
    if (f.visit_form) out += '<button class="block" data-savevisit="1" ' + (S.busy || (ranked && !S.dirty) ? "disabled" : "") + '>' + t(S.busy ? "saving" : "saveVisit") + '</button>';
    if (ranked && !S.dirty) out += '<div class="pill ok" style="margin-top:14px">' + ic("check", 12) + ' ' + t("savedVisit") + '</div>';
    return out;
  }

  /* ---------- shell ---------- */
  function render() {
    var h;
    if (S.loading) h = '<div class="loading"><div class="eyebrow">Energy Passport</div></div>';
    else if (!S.data) h = langs() + viewLogin();
    else {
      var views = { home: viewHome, match: viewMatch, visit: viewVisit, programme: viewProgramme, corners: viewCorners };
      if (!views[S.tab] || ((S.tab === "programme" || S.tab === "corners") && !S.data.features.show_info)) S.tab = "home";
      var body = views[S.tab]();
      if (S.tab !== "home") body = '<button class="sm ghost backhome" data-home="1" aria-label="' + esc(t("navHome")) + '">&lsaquo; ' + t("navHome") + '</button><main class="sub">' + body + '</main>';
      var tabs = [["home", "home", "navHome", 0], ["match", "match", "navMatch", 0], ["visit", "route", "navVisit", 0], ["programme", "clock", "navProgramme", !S.data.features.show_info], ["corners", "grid", "navCorners", !S.data.features.show_info]];
      h = langs() + (cfg.DEMO ? '<div class="ribbon">' + t("demoBanner") + '</div>' : '') + body +
        '<nav>' + tabs.map(function (x) { return '<button ' + (x[3] ? "disabled" : 'data-tab="' + x[0] + '"') + ' class="' + (S.tab === x[0] ? "act" : "") + '">' + ic(x[3] ? "lock" : x[1], 22) + t(x[2]) + '</button>'; }).join("") + '</nav>';
    }
    if (S.toast) h += '<div class="toast" role="status">' + esc(S.toast) + '</div>';
    root.innerHTML = h;
    document.documentElement.lang = I18N.lang;
    bind();
  }

  function bind() {
    var q = function (s) { return root.querySelectorAll(s); }, one = function (s) { return root.querySelector(s); };
    if (!S.data) {
      var inp = one("#codeIn");
      if (inp) {
        var go = function (c) { c = (c || "").trim().toLowerCase(); if (!c) return; S.token = c; S.loading = true; lsSet("ep_token", c); setManifest(c); render(); load(); };
        one("#goBtn").onclick = function () { go(inp.value); };
        inp.onkeydown = function (e) { if (e.key === "Enter") go(inp.value); };
        q("[data-code]").forEach(function (b) { b.onclick = function () { go(b.getAttribute("data-code")); }; });
      }
      return;
    }
    q("nav [data-tab]").forEach(function (b) { b.onclick = function () { S.tab = b.getAttribute("data-tab"); S.editing = false; S.draft = null; render(); window.scrollTo(0, 0); }; });
    q("[data-go]").forEach(function (b) { b.onclick = function () { S.tab = b.getAttribute("data-go"); if (S.tab === "match") startWizard(); render(); window.scrollTo(0, 0); }; });
    q("[data-demo]").forEach(function (b) { b.onclick = function () { var k = b.getAttribute("data-demo"); if (k === "reset") { DEMO.reset(); S.tab = "home"; S.editing = false; S.draft = null; } else DEMO.setFeature(k, !DEMO.features()[k]); load(); }; });
    /* match wizard */
    q("[data-opt]").forEach(function (b) { b.onclick = function () { var st = EP.STEPS[S.step], l = S.draft[st.key], k = b.getAttribute("data-opt"), ix = l.indexOf(k); if (ix >= 0) l.splice(ix, 1); else l.push(k); saveDraft(); render(); }; });
    q("[data-goto]").forEach(function (b) { b.onclick = function () { S.step = +b.getAttribute("data-goto"); saveDraft(); render(); window.scrollTo(0, 0); }; });
    var nx = one("[data-next]"); if (nx) nx.onclick = function () { S.step = Math.min(EP.STEPS.length - 1, S.step + 1); saveDraft(); render(); window.scrollTo(0, 0); };
    var bk = one("[data-back]"); if (bk) bk.onclick = function () {
      if (S.step > 0) { S.step--; saveDraft(); }
      else { if (EP.isComplete(S.data.profile)) clearDraft(); S.editing = false; S.draft = null; S.tab = "home"; }
      render(); window.scrollTo(0, 0);
    };
    q("[data-spk]").forEach(function (b) { b.onclick = function () { S.spk = b.getAttribute("data-spk"); render(); }; });
    var pb = one("[data-push]"); if (pb) pb.onclick = enablePush;
    var sc = one("[data-spkcancel]"); if (sc) sc.onclick = function () { S.spk = null; render(); };
    var mailBody = function (pf) {
      var note = ((one("#spkText") || {}).value || "").replace(/\s+/g, " ").trim().slice(0, 280), me = (S.data && S.data.me) || {}, mf = firstName(me);
      return "Hoi " + pf + ",\n\n" + mf + (me.name ? " (" + me.name + ")" : "") + " is jouw Energy Twin voor Be-One: Feel the Energy!\n\n" + (note ? note + "\n\n" : "") + "Tot op het event!\n" + mf;
    };
    var ss = one("[data-spksend]"); if (ss) ss.onclick = function () {
      // Opens the employee's own mail app with a ready-made message to the twin. Nothing is sent by the app itself.
      var url = "mailto:" + encodeURIComponent(ss.getAttribute("data-mail")).replace(/%40/g, "@") + "?subject=" + encodeURIComponent(t("mailSubject")) + "&body=" + encodeURIComponent(mailBody(ss.getAttribute("data-first")));
      var lk = document.createElement("a"); lk.href = url; lk.style.display = "none"; document.body.appendChild(lk); lk.click(); lk.remove();
      S.spk = null; render(); toast(t("spkSent"));
    };
    var sc2 = one("[data-spkcopy]"); if (sc2) sc2.onclick = function () {
      // For when the mail app does not open or the person prefers another app: copy the message to paste anywhere.
      var text = mailBody(sc2.getAttribute("data-first")), done = function () { toast(t("spkCopied")); };
      var fallback = function () {
        var ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
        document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
        try { document.execCommand("copy"); done(); } catch (e) { toast(t("spkCopyErr")); } ta.remove();
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
    };
    var hm = one("[data-home]"); if (hm) hm.onclick = function () { S.editing = false; S.draft = null; S.tab = "home"; render(); window.scrollTo(0, 0); };
    var ed = one("[data-edit]"); if (ed) ed.onclick = function () { startWizard(); render(); window.scrollTo(0, 0); };
    var sd = one("[data-send]"); if (sd) sd.onclick = function () {
      S.busy = true; render();
      sb.rpc("save_profile", { p_token: S.token, p_answers: EP.sanitize(S.draft) }).then(function (r) {
        S.busy = false;
        if (r.error) return rpcErr(r.error);
        S.editing = false; S.draft = null; clearDraft(); return load();
      }, function () { S.busy = false; rpcErr(); });
    };
    /* visit ranking */
    q("[data-rank]").forEach(function (s) { s.onchange = function () { var id = +s.getAttribute("data-rank"), to = +s.value - 1; S.order = S.order.filter(function (x) { return x !== id; }); S.order.splice(to, 0, id); S.dirty = true; render(); }; });
    q("[data-grip]").forEach(function (g) { g.onpointerdown = function (e) { e.preventDefault(); drag(g, e); }; });
    var sv = one("[data-savevisit]"); if (sv) sv.onclick = function () {
      S.busy = true; render();
      sb.rpc("save_visit_prefs", { p_token: S.token, p_ranking: S.order }).then(function (r) {
        S.busy = false;
        if (r.error) return rpcErr(r.error);
        return load().then(function () { toast(t("savedVisit")); });
      }, function () { S.busy = false; rpcErr(); });
    };
  }

  /* drag to reorder the time slots (the numbers next to them work too) */
  function drag(grip, e) {
    var list = root.querySelector("#rank"), row = grip.parentNode;
    row.classList.add("drag");
    function mv(ev) {
      var rows = [].slice.call(list.children).filter(function (r) { return r !== row; }), idx = 0;
      rows.forEach(function (r) { var b = r.getBoundingClientRect(); if (ev.clientY > b.top + b.height / 2) idx++; });
      list.insertBefore(row, rows[idx] || null);
    }
    function up() {
      document.removeEventListener("pointermove", mv); document.removeEventListener("pointerup", up); document.removeEventListener("pointercancel", up);
      S.order = [].map.call(list.children, function (r) { return +r.getAttribute("data-id"); });
      S.dirty = true; render();
    }
    document.addEventListener("pointermove", mv); document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
  }

  /* ---------- start ---------- */
  S.token = readToken();
  setManifest(S.token);
  window.addEventListener("hashchange", function () { var tk = readToken(); if (tk && tk !== S.token) { S.token = tk; S.loading = true; render(); load(); } });
  if (S.token) { render(); load(); } else { S.loading = false; render(); }
})();
