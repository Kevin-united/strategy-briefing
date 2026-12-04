/* Energy Passport: admin page (Supabase Auth, admins only). */
(function () {
  "use strict";
  var cfg = window.APP_CONFIG || {}, EP = window.EP, root = document.getElementById("root");
  var sb = (window.supabase && cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : (window.__ADMIN_TEST_CLIENT || null);
  var S = { user: null, ok: false, loading: true, d: null, msg: null, preview: { match: null, visit: null }, filter: "", busy: false };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function msg(kind, text) { S.msg = text ? { kind: kind, text: text } : null; render(); }
  function pct(x) { return Math.round(Math.sqrt(Math.max(0, x)) * 100) + "%"; }
  function labelOf(k) { var l = EP.LABELS[k]; return l ? l.en : k; }

  /* ---------- data access ---------- */
  function selectAll(table, cols) {
    var out = [], from = 0, step = 1000;
    function next() {
      return sb.from(table).select(cols || "*").range(from, from + step - 1).then(function (r) {
        if (r.error) throw r.error;
        out = out.concat(r.data || []);
        if ((r.data || []).length < step) return out;
        from += step; return next();
      });
    }
    return next();
  }
  function chunked(rows, fn) {
    var i = 0;
    function step() { if (i >= rows.length) return Promise.resolve(); var part = rows.slice(i, i + 200); i += 200; return fn(part).then(function (r) { if (r && r.error) throw r.error; return step(); }); }
    return step();
  }
  function loadAll() {
    return Promise.all([selectAll("employees"), selectAll("profiles"), selectAll("visit_prefs"), selectAll("visit_assignments"), selectAll("matches"), selectAll("visit_slots"), sb.from("settings").select("*").eq("id", 1).single()])
      .then(function (r) {
        if (r[6].error) throw r[6].error;
        S.d = { employees: r[0], profiles: r[1], prefs: r[2], assigns: r[3], matches: r[4], slots: r[5].sort(function (a, b) { return a.id - b.id; }), features: r[6].data.features };
        S.loading = false; render();
      });
  }
  function fail(e) { S.busy = false; msg("err", (e && e.message) || "Something went wrong"); }

  /* ---------- helpers ---------- */
  function appBase() { return (cfg.APP_URL || (location.origin + location.pathname.replace(/admin\.html$/, "index.html"))).replace(/#.*$/, ""); }
  function linkFor(e) { return appBase() + "#" + e.token; }
  function download(name, text) {
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function csvCell(v) { v = String(v == null ? "" : v); return /[",;\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function toCsv(rows) { return rows.map(function (r) { return r.map(csvCell).join(","); }).join("\r\n"); }
  function parseCsv(text) {
    text = text.replace(/^﻿/, "");
    var first = text.split(/\r?\n/)[0] || "", delim = (first.split(";").length > first.split(",").length) ? ";" : ",";
    var rows = [], row = [], cell = "", q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === delim) { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return x.trim() !== ""; }); });
  }
  function byId(list, key) { var m = {}; list.forEach(function (x) { m[x[key || "id"]] = x; }); return m; }

  /* ---------- views ---------- */
  function viewLogin() {
    return '<div class="login"><div class="eyebrow">Energy Passport</div><h1 class="display" style="font-size:22px">Control room</h1>' +
      '<input type="email" id="em" placeholder="Email" autocomplete="username"><input type="password" id="pw" placeholder="Password" autocomplete="current-password">' +
      (S.msg ? '<div class="msg ' + S.msg.kind + '">' + esc(S.msg.text) + '</div>' : '') + '<button id="login">Sign in</button></div>';
  }
  function viewDenied() { return '<div class="login"><h1 class="display" style="font-size:20px">No access</h1><p class="muted">This account is not an admin. Ask an admin to add it to the admins table.</p><button class="ghost" id="logout">Sign out</button></div>'; }

  function viewMain() {
    var d = S.d, emp = d.employees, prof = byId(d.profiles, "employee_id"), pref = byId(d.prefs, "employee_id"), asg = byId(d.assigns, "employee_id");
    var complete = d.profiles.filter(function (p) { return EP.isComplete(p.answers); }).length;
    var matched = {}; d.matches.forEach(function (m) { matched[m.employee_id] = 1; });
    var tiles = [[emp.length, "Employees"], [complete, "Form completed"], [d.prefs.length, "Visit time chosen"], [Object.keys(matched).length, "PowerMatch saved"], [d.assigns.length, "Visit assigned"]];
    var out = '<div class="admhead"><div><div class="eyebrow">Energy Passport</div><h1 class="display" style="font-size:24px;margin-top:8px">Control room</h1></div><div><button class="ghost sm" id="refresh">Refresh</button> <button class="ghost sm" id="logout">Sign out</button></div></div>';
    if (S.msg) out += '<div class="msg ' + S.msg.kind + '">' + esc(S.msg.text) + '</div>';
    out += '<div class="tiles">' + tiles.map(function (t) { return '<div class="tile"><div class="n">' + t[0] + '</div><div class="l">' + t[1] + '</div></div>'; }).join("") + '</div>';

    /* phases */
    var F = d.features, sw = [["match_form", "PowerMatch form is open", "Employees can fill in and edit their answers."], ["visit_form", "Visit time form is open", "Employees can rank the three Be-One time slots."],
      ["match_result", "Show PowerMatch to employees", "Turn on after you saved the matching."], ["visit_result", "Show Be-One time slot to employees", "Turn on after you saved the assignment."]];
    out += '<h2 class="sec">Phases</h2><div class="card">' + sw.map(function (s) { return '<label class="switch"><input type="checkbox" data-feat="' + s[0] + '"' + (F[s[0]] ? " checked" : "") + '><span>' + s[1] + '<small>' + s[2] + '</small></span></label>'; }).join("") + '</div>';

    /* employees */
    var q = S.filter.toLowerCase(), rows = emp.filter(function (e) { return !q || (e.name + " " + (e.email || "")).toLowerCase().indexOf(q) >= 0; });
    var mt = {}; d.matches.forEach(function (m) { (mt[m.employee_id] = mt[m.employee_id] || []).push(m.partner_id); });
    var eById = byId(emp);
    out += '<h2 class="sec">Employees</h2><div class="card"><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px">' +
      '<label class="btn sm">Import CSV<input type="file" id="csv" accept=".csv,text/csv" hidden></label><button class="ghost sm" id="tpl">Download template</button>' +
      '<button class="ghost sm" id="links">Export personal links (CSV)</button><input type="text" id="filter" placeholder="Search name or email" value="' + esc(S.filter) + '" style="max-width:260px;padding:10px 14px"></div>' +
      '<p class="muted" style="margin:0 0 12px">CSV columns: <b>name, email, role, linkedin</b>. Existing emails are skipped. Every new employee gets a unique random code and link.</p>' +
      '<div class="scroll"><table><thead><tr><th>Name</th><th>Email</th><th>Form</th><th>Visit choice</th><th>Slot</th><th>PowerMatch</th><th></th></tr></thead><tbody>' +
      rows.slice(0, 300).map(function (e) {
        var p = prof[e.id], pr = pref[e.id], a = asg[e.id], ms = (mt[e.id] || []).map(function (id) { return eById[id] ? eById[id].name : "?"; }).join(", ");
        return '<tr><td>' + esc(e.name) + '</td><td>' + esc(e.email) + '</td><td>' + (p && EP.isComplete(p.answers) ? "✓" : "–") + '</td><td>' + (pr ? esc(pr.ranking.join(" › ")) : "–") + '</td><td>' + (a ? "Option " + a.slot_id : "–") + '</td><td>' + esc(ms || "–") + '</td><td><button class="ghost sm" data-copy="' + esc(e.id) + '">Copy link</button></td></tr>';
      }).join("") + '</tbody></table></div>' + (rows.length > 300 ? '<p class="muted">Showing 300 of ' + rows.length + '. Use the search box.</p>' : '') + '</div>';

    /* visit slots + assignment */
    var demand = {}; d.slots.forEach(function (s) { demand[s.id] = [0, 0, 0]; });
    d.prefs.forEach(function (p) { (p.ranking || []).forEach(function (sid, i) { if (demand[sid] && i < 3) demand[sid][i]++; }); });
    var cnt = {}; d.assigns.forEach(function (a) { cnt[a.slot_id] = (cnt[a.slot_id] || 0) + 1; });
    var pv = S.preview.visit;
    out += '<h2 class="sec">Be-One visit</h2><div class="card"><table><thead><tr><th>Option</th><th>Time</th><th>Capacity</th><th>1st choice</th><th>2nd</th><th>3rd</th><th>Assigned (saved)</th>' + (pv ? '<th>Preview</th>' : '') + '</tr></thead><tbody>' +
      d.slots.map(function (s) {
        return '<tr><td>Option ' + s.id + '</td><td><input type="text" class="num" style="width:150px" data-slotlabel="' + s.id + '" value="' + esc(s.label) + '"></td><td><input type="text" class="num" data-slotcap="' + s.id + '" value="' + s.capacity + '"></td><td>' + demand[s.id][0] + '</td><td>' + demand[s.id][1] + '</td><td>' + demand[s.id][2] + '</td><td>' + (cnt[s.id] || 0) + '</td>' + (pv ? '<td><b>' + (pv.count[s.id] || 0) + '</b></td>' : '') + '</tr>';
      }).join("") + '</tbody></table><div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px"><button class="ghost sm" id="saveslots">Save slots</button><button class="sm" id="runvisit">Preview assignment</button>' + (pv ? '<button class="sm" id="savevisit">Save this assignment</button>' : '') + '</div>';
    var totalCap = d.slots.reduce(function (a, s) { return a + s.capacity; }, 0);
    if (totalCap < emp.length) out += '<div class="msg err">Total capacity (' + totalCap + ') is lower than the number of employees (' + emp.length + ').</div>';
    if (pv) out += '<div class="msg ok">Preview: ' + pv.rankHit[1] + ' got their 1st choice, ' + pv.rankHit[2] + ' their 2nd, ' + pv.rankHit[3] + ' their 3rd; ' + pv.noPreference + ' had not chosen (filled into free places); ' + pv.unassigned.length + ' without a slot. Not saved yet.</div>';
    out += '</div>';

    /* matching */
    var mp = S.preview.match;
    out += '<h2 class="sec">PowerMatch</h2><div class="card"><p class="muted" style="margin-top:0">' + complete + ' of ' + emp.length + ' employees completed the form. Everyone who completed it is paired with exactly one PowerMatch (a trio if the number is odd).</p>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap"><button class="sm" id="runmatch">Preview matching</button>' + (mp ? '<button class="sm" id="savematch">Save this matching</button>' : '') + '</div>';
    if (mp) {
      out += '<div class="msg ok">Preview: ' + mp.pairs.length + ' pairs' + (mp.trios.length ? ' and ' + mp.trios.length + ' trio' : '') + ', ' + mp.skipped + ' employees skipped (form not completed). Not saved yet.</div><div class="scroll"><table><thead><tr><th>Person A</th><th>Person B</th><th>Fit</th><th>In common</th></tr></thead><tbody>' +
        mp.pairs.map(function (p) { var r = mp.rows.filter(function (x) { return x.employee_id === p[0] && x.partner_id === p[1]; })[0]; return '<tr><td>' + esc(eById[p[0]].name) + '</td><td>' + esc(eById[p[1]].name) + '</td><td>' + pct(r.score) + '</td><td>' + esc(r.shared.map(labelOf).join(", ")) + '</td></tr>'; }).join("") +
        mp.trios.map(function (t) { return '<tr><td colspan="4">Trio: ' + t.map(function (id) { return esc(eById[id].name); }).join(", ") + '</td></tr>'; }).join("") + '</tbody></table></div>';
    }
    out += '</div>';

    /* exports */
    out += '<h2 class="sec">Exports</h2><div class="card" style="display:flex;gap:10px;flex-wrap:wrap"><button class="ghost sm" id="exmatch">PowerMatches (CSV)</button><button class="ghost sm" id="exvisit">Visit slots (CSV)</button></div>';
    return out;
  }

  function render() { root.innerHTML = S.loading ? '<div class="loading"><div class="eyebrow">…</div></div>' : !S.user ? viewLogin() : !S.ok ? viewDenied() : viewMain(); bind(); }

  /* ---------- actions ---------- */
  function bind() {
    var one = function (s) { return root.querySelector(s); }, all = function (s) { return root.querySelectorAll(s); };
    var on = function (s, fn) { var el = one(s); if (el) el.onclick = fn; };
    on("#login", function () {
      sb.auth.signInWithPassword({ email: one("#em").value.trim(), password: one("#pw").value }).then(function (r) { if (r.error) return msg("err", r.error.message); boot(); });
    });
    on("#logout", function () { sb.auth.signOut().then(function () { S.user = null; S.ok = false; S.d = null; S.msg = null; render(); }); });
    on("#refresh", function () { loadAll().then(function () { msg("ok", "Refreshed."); }, fail); });
    all("[data-feat]").forEach(function (c) {
      c.onchange = function () {
        var f = Object.assign({}, S.d.features); f[c.getAttribute("data-feat")] = c.checked;
        sb.from("settings").update({ features: f }).eq("id", 1).then(function (r) { if (r.error) return fail(r.error); S.d.features = f; msg("ok", "Saved."); }, fail);
      };
    });
    var fl = one("#filter"); if (fl) fl.oninput = function () { S.filter = fl.value; var pos = fl.selectionStart; render(); var n = one("#filter"); n.focus(); n.setSelectionRange(pos, pos); };
    all("[data-copy]").forEach(function (b) { b.onclick = function () { var e = S.d.employees.filter(function (x) { return x.id === b.getAttribute("data-copy"); })[0]; var l = linkFor(e); (navigator.clipboard ? navigator.clipboard.writeText(l) : Promise.reject()).then(function () { msg("ok", "Link copied for " + e.name); }, function () { window.prompt("Copy this link", l); }); }; });
    on("#tpl", function () { download("employees-template.csv", toCsv([["name", "email", "role", "linkedin"], ["Sara Peeters", "sara.peeters@example.com", "Energy consultant", "https://www.linkedin.com/in/example"]])); });
    on("#links", function () { download("personal-links.csv", toCsv([["name", "email", "code", "link"]].concat(S.d.employees.map(function (e) { return [e.name, e.email, e.token, linkFor(e)]; })))); });
    var csv = one("#csv"); if (csv) csv.onchange = function () { if (csv.files[0]) importCsv(csv.files[0]); };

    on("#saveslots", function () {
      var ups = S.d.slots.map(function (s) { var cap = parseInt(one('[data-slotcap="' + s.id + '"]').value, 10); return { id: s.id, label: one('[data-slotlabel="' + s.id + '"]').value.trim(), capacity: isNaN(cap) || cap < 0 ? s.capacity : cap }; });
      sb.from("visit_slots").upsert(ups).then(function (r) { if (r.error) return fail(r.error); S.preview.visit = null; loadAll().then(function () { msg("ok", "Slots saved."); }, fail); }, fail);
    });
    on("#runvisit", function () {
      var slots = S.d.slots.map(function (s) { var cap = parseInt(one('[data-slotcap="' + s.id + '"]').value, 10); return { id: s.id, capacity: isNaN(cap) ? s.capacity : cap }; });
      var prefs = byId(S.d.prefs, "employee_id");
      var people = S.d.employees.map(function (e) { return { id: e.id, ranking: prefs[e.id] ? prefs[e.id].ranking : null }; });
      S.preview.visit = EP.assignVisits(people, slots, EP.mulberry32(Math.floor(Math.random() * 1e9))); S.preview.visit.slots = slots; render();
    });
    on("#savevisit", function () {
      var pv = S.preview.visit, rows = Object.keys(pv.assign).map(function (id) { return { employee_id: id, slot_id: pv.assign[id] }; });
      if (!window.confirm("Replace the saved assignment (" + S.d.assigns.length + " people) with this one (" + rows.length + " people)?")) return;
      S.busy = true;
      sb.from("visit_slots").upsert(pv.slots.map(function (s) { return { id: s.id, label: S.d.slots.filter(function (x) { return x.id === s.id; })[0].label, capacity: s.capacity }; })).then(function () {
        return sb.from("visit_assignments").delete().not("employee_id", "is", null);
      }).then(function (r) { if (r && r.error) throw r.error; return chunked(rows, function (part) { return sb.from("visit_assignments").insert(part); }); })
        .then(function () { S.preview.visit = null; return loadAll(); }).then(function () { msg("ok", "Assignment saved. Turn on 'Show Be-One time slot' when you are ready."); }, fail);
    });
    on("#runmatch", function () {
      var prof = S.d.profiles.map(function (p) { return { id: p.employee_id, answers: p.answers }; });
      var have = {}; prof.forEach(function (p) { have[p.id] = 1; });
      var res = EP.pairUp(prof); res.skipped = S.d.employees.length - res.matched; S.preview.match = res; render();
    });
    on("#savematch", function () {
      var mp = S.preview.match;
      if (!window.confirm("Replace the saved matching with this one (" + mp.rows.length + " links)?")) return;
      S.busy = true;
      sb.from("matches").delete().not("employee_id", "is", null).then(function (r) { if (r && r.error) throw r.error; return chunked(mp.rows, function (part) { return sb.from("matches").insert(part); }); })
        .then(function () { S.preview.match = null; return loadAll(); }).then(function () { msg("ok", "Matching saved. Turn on 'Show PowerMatch to employees' when you are ready."); }, fail);
    });
    on("#exmatch", function () {
      var e = byId(S.d.employees);
      download("powermatches.csv", toCsv([["name", "email", "powermatch", "powermatch_email", "fit", "in_common"]].concat(S.d.matches.map(function (m) { var a = e[m.employee_id], b = e[m.partner_id]; return [a.name, a.email, b.name, b.email, Math.round(Math.sqrt(m.score || 0) * 100) + "%", (m.shared || []).map(labelOf).join("; ")]; }))));
    });
    on("#exvisit", function () {
      var e = byId(S.d.employees), sl = byId(S.d.slots), pr = byId(S.d.prefs, "employee_id");
      download("visit-slots.csv", toCsv([["name", "email", "assigned_slot", "choice_order"]].concat(S.d.assigns.map(function (a) { var x = e[a.employee_id]; return [x.name, x.email, "Option " + a.slot_id + " " + (sl[a.slot_id] ? sl[a.slot_id].label : ""), pr[a.employee_id] ? pr[a.employee_id].ranking.join(">") : ""]; }))));
    });
  }

  function importCsv(file) {
    var fr = new FileReader();
    fr.onload = function () {
      var rows = parseCsv(String(fr.result)), head = rows.shift() || [], idx = {};
      head.forEach(function (h, i) { idx[h.trim().toLowerCase()] = i; });
      if (idx.name == null || idx.email == null) return msg("err", "The CSV needs the columns: name, email (role and linkedin are optional).");
      var seen = {}, bad = 0, list = [];
      rows.forEach(function (r) {
        var name = (r[idx.name] || "").trim(), email = (r[idx.email] || "").trim().toLowerCase();
        if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || seen[email]) { bad++; return; }
        seen[email] = 1;
        var li = idx.linkedin != null ? (r[idx.linkedin] || "").trim() : "";
        list.push({ name: name, email: email, role: idx.role != null ? (r[idx.role] || "").trim() || null : null, linkedin: /^https:\/\//.test(li) ? li : null });
      });
      var before = S.d.employees.length;
      chunked(list, function (part) { return sb.from("employees").upsert(part, { onConflict: "email", ignoreDuplicates: true }); })
        .then(loadAll).then(function () { msg("ok", "Imported " + (S.d.employees.length - before) + " new employees (" + (list.length - (S.d.employees.length - before)) + " already existed, " + bad + " rows skipped as invalid or duplicate)."); }, fail);
    };
    fr.readAsText(file);
  }

  /* ---------- boot ---------- */
  function boot() {
    if (!sb) { S.loading = false; root.innerHTML = '<div class="login"><p class="muted">Set SUPABASE_URL and SUPABASE_ANON_KEY in js/config.js first (and set DEMO to false).</p></div>'; return; }
    sb.auth.getSession().then(function (r) {
      S.user = r.data && r.data.session ? r.data.session.user : null;
      if (!S.user) { S.loading = false; return render(); }
      return sb.rpc("is_admin").then(function (a) {
        S.ok = a.data === true; if (!S.ok) { S.loading = false; return render(); }
        return loadAll();
      });
    }).catch(fail);
  }
  window.__adminBoot = boot;
  boot();
})();
