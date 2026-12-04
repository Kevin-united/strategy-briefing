/* Energy Passport: admin page (Supabase Auth, admins only). */
(function () {
  "use strict";
  var cfg = window.APP_CONFIG || {}, EP = window.EP, root = document.getElementById("root");
  var sb = (window.supabase && cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : (window.__ADMIN_TEST_CLIENT || null);
  var S = { user: null, ok: false, loading: true, d: null, msg: null, preview: { visit: null }, filter: "", busy: false };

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
    return Promise.all([selectAll("employees"), selectAll("profiles"), selectAll("visit_prefs"), selectAll("visit_assignments"), selectAll("matches"), selectAll("visit_slots"), sb.from("settings").select("*").eq("id", 1).single(), selectAll("checkins").catch(function () { S.noCheckins = true; return []; })])
      .then(function (r) {
        if (r[6].error) throw r[6].error;
        S.d = { checkins: r[7], employees: r[0], profiles: r[1], prefs: r[2], assigns: r[3], matches: r[4], slots: r[5].sort(function (a, b) { return a.id - b.id; }), features: r[6].data.features, settings: r[6].data };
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
  function toCsv(rows) { return rows.map(function (r) { return r.map(csvCell).join(";"); }).join("\r\n"); }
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
    var tiles = [[emp.length, "Employees"], [complete, "Form completed"], [d.prefs.length, "Visit time chosen"], [Object.keys(matched).length, "PowerMatch saved"], [d.assigns.length, "Visit assigned"], [d.checkins.length, "Checked in"]];
    var ci = byId(d.checkins, "employee_id");
    var out = '<div class="admhead"><div><div class="eyebrow">Energy Passport</div><h1 class="display" style="font-size:24px;margin-top:8px">Control room</h1></div><div><button class="ghost sm" id="refresh">Refresh</button> <button class="ghost sm" id="logout">Sign out</button></div></div>';
    if (S.msg) out += '<div class="msg ' + S.msg.kind + '">' + esc(S.msg.text) + '</div>';
    out += '<div class="tiles">' + tiles.map(function (t) { return '<div class="tile"><div class="n"' + (t[1] === "Checked in" ? ' id="tilecheck"' : '') + '>' + t[0] + '</div><div class="l">' + t[1] + '</div></div>'; }).join("") + '</div>';
    out += '<h2 class="sec">Door check-in</h2><div id="doorbox"></div>';

    /* phases */
    var F = d.features, sw = [["match_form", "PowerMatch form is open", "Employees can fill in and edit their answers."], ["visit_form", "Visit time form is open", "Employees can rank the three Be-One time slots."],
      ["match_result", "Show PowerMatch to employees", "Turn on when employees may see their PowerMatch. Until then the matching can still be refreshed."], ["visit_result", "Show Be-One time slot to employees", "Turn on after you saved the assignment."]];
    out += '<h2 class="sec">Phases</h2><div class="card">' + sw.map(function (s) { return '<label class="switch"><input type="checkbox" data-feat="' + s[0] + '"' + (F[s[0]] ? " checked" : "") + '><span>' + s[1] + '<small>' + s[2] + '</small></span></label>'; }).join("") + '</div>';

    /* employees */
    var q = S.filter.toLowerCase(), rows = emp.filter(function (e) { return !q || (e.name + " " + (e.email || "")).toLowerCase().indexOf(q) >= 0; });
    var mt = {}; d.matches.forEach(function (m) { (mt[m.employee_id] = mt[m.employee_id] || []).push(m.partner_id); });
    var eById = byId(emp);
    out += '<h2 class="sec">Employees</h2><div class="card"><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px">' +
      '<label class="btn sm">Import CSV<input type="file" id="csv" accept=".csv,text/csv" hidden></label><button class="ghost sm" id="tpl">Download template</button>' +
      '<button class="ghost sm" id="links">Export personal links (CSV)</button><input type="text" id="filter" placeholder="Search name or email" value="' + esc(S.filter) + '" style="max-width:260px;padding:10px 14px"></div>' +
      '<p class="muted" style="margin:0 0 12px">CSV columns: <b>name, email, role, linkedin</b>. Existing emails are skipped. Every new employee gets a unique random code and link.</p>' +
      '<div class="scroll"><table><thead><tr><th>Name</th><th>Email</th><th>Form</th><th>Visit choice</th><th>Slot</th><th>PowerMatch</th><th>Door</th><th></th></tr></thead><tbody>' +
      rows.slice(0, 300).map(function (e) {
        var p = prof[e.id], pr = pref[e.id], a = asg[e.id], ms = (mt[e.id] || []).map(function (id) { return eById[id] ? eById[id].name : "?"; }).join(", ");
        return '<tr><td>' + esc(e.name) + '</td><td>' + esc(e.email) + '</td><td>' + (p && EP.isComplete(p.answers) ? "✓" : "–") + '</td><td>' + (pr ? esc(pr.ranking.join(" › ")) : "–") + '</td><td>' + (a ? "Option " + a.slot_id : "–") + '</td><td>' + esc(ms || "–") + '</td><td>' + (ci[e.id] ? fmtTime(ci[e.id].checked_in_at) : "–") + '</td><td><button class="ghost sm" data-copy="' + esc(e.id) + '">Copy link</button></td></tr>';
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

    /* matching (automatic) */
    var cs = d.settings || {}, am = cs.auto_match || { enabled: true, min: 100, step: 50 }, hasAuto = d.settings && cs.auto_match !== undefined;
    out += '<h2 class="sec">PowerMatch (automatic)</h2><div class="card">';
    if (!hasAuto) out += '<div class="msg err">Automatic matching is not installed yet. Run supabase/migration-automatch.sql in the Supabase SQL editor, then refresh.</div>';
    else {
      var mn = am.min || 100, stp = Math.max(1, am.step || 50), next = complete < mn ? mn : mn + (Math.floor((complete - mn) / stp) + 1) * stp;
      var pairsSeen = d.matches.filter(function (m) { return m.employee_id < m.partner_id; });
      out += '<p class="muted" style="margin-top:0">' + complete + ' of ' + emp.length + ' employees completed the form. Matching starts at <b>' + mn + '</b> completed forms and is refreshed every <b>' + stp + '</b> (next at <b>' + next + '</b>). ' +
        (d.features.match_result ? 'PowerMatch is <b>visible</b> to employees: existing pairs are fixed, and people who complete the form later are paired with each other automatically.' : 'PowerMatch is <b>not visible</b> yet: every refresh pairs everybody again from scratch for the best overall result. Turn on "Show PowerMatch to employees" above to publish.') + '</p>' +
        '<div class="msg ' + (am.enabled === false ? 'err' : 'ok') + '">' + (am.enabled === false ? 'Automatic matching is OFF.' : 'Automatic matching is ON.') + ' Last run: ' + (cs.match_last_at ? new Date(cs.match_last_at).toLocaleString() + ' &middot; ' + esc(cs.match_last_info || "") : 'never') + (cs.match_requested ? ' &middot; run requested, starting within a minute' : '') + '</div>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:12px 0"><label class="muted"><input type="checkbox" id="amon"' + (am.enabled === false ? '' : ' checked') + '> automatic</label>' +
        '<label class="muted">start at <input type="text" class="num" style="width:70px" id="ammin" value="' + mn + '"></label><label class="muted">refresh every <input type="text" class="num" style="width:70px" id="amstep" value="' + stp + '"></label>' +
        '<button class="ghost sm" id="amsave">Save settings</button><button class="sm" id="amrun">Run matching now</button></div>' +
        '<p class="muted">' + pairsSeen.length + ' pairs saved. "Run matching now" ignores the start threshold' + (d.features.match_result ? ' and, because PowerMatch is visible, only pairs people who have no match yet. To re-pair everybody, switch "Show PowerMatch" off first.' : '.') + '</p>';
      if (pairsSeen.length) out += '<div class="scroll"><table><thead><tr><th>Person A</th><th>Person B</th><th>Fit</th><th>In common</th></tr></thead><tbody>' +
        pairsSeen.slice(0, 300).map(function (m) { return '<tr><td>' + esc((eById[m.employee_id] || {}).name) + '</td><td>' + esc((eById[m.partner_id] || {}).name) + '</td><td>' + pct(+m.score) + '</td><td>' + esc((m.shared || []).map(labelOf).join(", ")) + '</td></tr>'; }).join("") + '</tbody></table></div>';
    }
    out += '</div>';

    /* exports */
    out += '<h2 class="sec">Exports</h2><div class="card" style="display:flex;gap:10px;flex-wrap:wrap"><button class="ghost sm" id="exmatch">PowerMatches (CSV)</button><button class="ghost sm" id="exvisit">Visit slots + group column (CSV)</button><button class="ghost sm" id="exdoor">Attendance (CSV)</button><button class="ghost sm" id="qrsheet">Printable QR sheet</button></div>';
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
    on("#logout", function () { stopCam(); sb.auth.signOut().then(function () { S.user = null; S.ok = false; S.d = null; S.msg = null; render(); }); });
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
    on("#amsave", function () {
      var mn = parseInt(one("#ammin").value, 10), stp = parseInt(one("#amstep").value, 10);
      if (isNaN(mn) || mn < 2 || isNaN(stp) || stp < 1) return msg("err", "Start must be at least 2 and refresh at least 1.");
      sb.from("settings").update({ auto_match: { enabled: one("#amon").checked, min: mn, step: stp } }).eq("id", 1).then(function (r) { if (r.error) return fail(r.error); return loadAll().then(function () { msg("ok", "Settings saved."); }); }, fail);
    });
    on("#amrun", function () {
      msg("ok", "Matching is running…");
      sb.from("settings").update({ match_requested: true }).eq("id", 1).then(function (r) {
        if (r.error) throw r.error;
        return sb.rpc("admin_run_tick");
      }).then(function (r) { if (r && r.error) throw r.error; return loadAll(); }).then(function () { msg("ok", "Matching done."); }, function () { loadAll().then(function () { msg("ok", "Run requested: the automatic job picks it up within a minute. Press Refresh then."); }); });
    });
    mountDoor();
    on("#exdoor", function () {
      var c = byId(S.d.checkins, "employee_id");
      download("attendance.csv", toCsv([["name", "email", "checked_in", "time"]].concat(S.d.employees.map(function (e) { return [e.name, e.email, c[e.id] ? "yes" : "no", c[e.id] ? c[e.id].checked_in_at : ""]; }))));
    });
    on("#qrsheet", function () {
      if (!window.EPQR) return msg("err", "QR library not loaded.");
      var w = window.open("", "_blank"); if (!w) return msg("err", "Allow pop-ups to open the printable sheet.");
      var cells = S.d.employees.map(function (e) { return '<div class="c">' + window.EPQR.svg(linkFor(e), { margin: 1 }) + '<div class="n">' + esc(e.name) + '</div></div>'; }).join("");
      w.document.write('<!DOCTYPE html><title>QR codes</title><style>body{font-family:Arial,sans-serif;margin:16px}.g{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}.c{border:1px solid #ccc;padding:8px;text-align:center;break-inside:avoid}.c svg{width:100%;height:auto}.n{font-size:13px;margin-top:4px}@media print{button{display:none}}</style><button onclick="print()">Print</button><div class="g">' + cells + '</div>');
      w.document.close();
    });
    on("#exmatch", function () {
      var e = byId(S.d.employees);
      download("powermatches.csv", toCsv([["name", "email", "powermatch", "powermatch_email", "fit", "in_common"]].concat(S.d.matches.map(function (m) { var a = e[m.employee_id], b = e[m.partner_id]; return [a.name, a.email, b.name, b.email, Math.round(Math.sqrt(m.score || 0) * 100) + "%", (m.shared || []).map(labelOf).join("; ")]; }))));
    });
    on("#exvisit", function () {
      var sl = byId(S.d.slots), pr = byId(S.d.prefs, "employee_id"), as = byId(S.d.assigns, "employee_id");
      var lab = function (id) { return sl[id] ? "Option " + id + " (" + sl[id].label + ")" : ""; };
      var rows = S.d.employees.slice().sort(function (a, b) { var x = as[a.id] ? as[a.id].slot_id : 99, y = as[b.id] ? as[b.id].slot_id : 99; return x - y || a.name.localeCompare(b.name); });
      download("visit-slots.csv", toCsv([["name", "email", "role", "assigned_slot", "choice_1", "choice_2", "choice_3", "group"]].concat(rows.map(function (e) {
        var r = pr[e.id] ? pr[e.id].ranking : [];
        return [e.name, e.email, e.role || "", as[e.id] ? lab(as[e.id].slot_id) : "", lab(r[0]), lab(r[1]), lab(r[2]), ""];
      }))));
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

  /* ---------- door check-in (camera scanner + manual fallback) ---------- */
  var door = { node: null, stream: null, timer: null, last: "", lastAt: 0 };
  function fmtTime(ts) { try { return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } }
  function doorCounts() { return S.d.checkins.length + " / " + S.d.employees.length; }
  function mountDoor() {
    var box = root.querySelector("#doorbox"); if (!box) return;
    if (!door.node) {
      door.node = document.createElement("div"); door.node.className = "card";
      door.node.innerHTML = '<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:12px"><div class="tile" style="padding:10px 18px"><div class="n" id="dcount" style="font-size:24px"></div><div class="l">Checked in</div></div>' +
        '<button class="sm" id="dstart">Start camera</button><button class="ghost sm" id="dstop" hidden>Stop camera</button></div>' +
        '<div id="dwarn"></div><div id="dcam" hidden style="max-width:420px;border-radius:14px;overflow:hidden;border:1px solid var(--line);margin-bottom:12px"><video id="dvideo" playsinline muted style="width:100%;display:block"></video></div>' +
        '<canvas id="dcanvas" hidden></canvas><div id="dres" class="msg" hidden style="font-size:16px"></div>' +
        '<input type="text" id="dsearch" placeholder="No QR? Search a name or email" style="max-width:320px;margin-top:6px"><div id="dlist"></div>';
      door.node.querySelector("#dstart").onclick = startCam;
      door.node.querySelector("#dstop").onclick = stopCam;
      door.node.querySelector("#dsearch").oninput = doorSearch;
    }
    box.appendChild(door.node);
    if (door.stream) { try { door.node.querySelector("#dvideo").play(); } catch (e) {} }
    door.node.querySelector("#dcount").textContent = doorCounts();
    door.node.querySelector("#dwarn").innerHTML = S.noCheckins ? '<div class="msg err">The check-in table is missing. Run supabase/migration-checkin.sql in the Supabase SQL editor, then refresh.</div>' : "";
  }
  function showRes(kind, text, undoId) {
    var el = door.node.querySelector("#dres"); el.hidden = false; el.className = "msg " + (kind === "ok" ? "ok" : "err");
    el.style.borderColor = kind === "warn" ? "#e8b25a" : ""; el.style.color = kind === "warn" ? "#e8b25a" : "";
    el.innerHTML = esc(text) + (undoId ? ' <button class="ghost sm" id="dundo" style="margin-left:10px">Undo</button>' : "");
    if (undoId) el.querySelector("#dundo").onclick = function () { undoCheckin(undoId); };
  }
  function beep(ok) { try { var C = window.AudioContext || window.webkitAudioContext, a = new C(), o = a.createOscillator(); o.frequency.value = ok ? 880 : 220; o.connect(a.destination); o.start(); setTimeout(function () { o.stop(); a.close(); }, ok ? 120 : 300); } catch (e) {} try { navigator.vibrate && navigator.vibrate(ok ? 80 : [120, 60, 120]); } catch (e) {} }
  function tokenFrom(text) {
    var t = String(text || "").trim(), i = t.indexOf("#"); if (i >= 0) t = t.slice(i + 1); if (t.indexOf("c=") === 0) t = t.slice(2);
    return /^[A-Za-z0-9]{6,32}$/.test(t) ? t.toLowerCase() : null;
  }
  function checkInEmployee(e, via) {
    var done = byId(S.d.checkins, "employee_id")[e.id];
    if (done) { showRes("warn", e.name + " was already checked in at " + fmtTime(done.checked_in_at), null); beep(false); return Promise.resolve(); }
    return sb.from("checkins").upsert({ employee_id: e.id }, { onConflict: "employee_id", ignoreDuplicates: true }).then(function (r) {
      if (r.error) throw r.error;
      S.d.checkins.push({ employee_id: e.id, checked_in_at: new Date().toISOString() });
      door.node.querySelector("#dcount").textContent = doorCounts();
      var tc = root.querySelector("#tilecheck"); if (tc) tc.textContent = S.d.checkins.length;
      showRes("ok", "Welcome, " + e.name + (e.role ? " (" + e.role + ")" : ""), e.id); beep(true);
    }).catch(function (err) { showRes("err", "Could not save: " + ((err && err.message) || "error")); beep(false); });
  }
  function undoCheckin(id) {
    sb.from("checkins").delete().eq("employee_id", id).then(function (r) {
      if (r.error) return showRes("err", r.error.message);
      S.d.checkins = S.d.checkins.filter(function (c) { return c.employee_id !== id; });
      door.node.querySelector("#dcount").textContent = doorCounts(); door.last = ""; showRes("warn", "Check-in undone.");
    });
  }
  function handleCode(text) {
    var tok = tokenFrom(text), now = Date.now();
    if (!tok) return;
    if (tok === door.last && now - door.lastAt < 4000) return;
    door.last = tok; door.lastAt = now;
    var e = S.d.employees.filter(function (x) { return String(x.token).toLowerCase() === tok; })[0];
    if (!e) { showRes("err", "Unknown code. Not on the guest list."); beep(false); return; }
    checkInEmployee(e);
  }
  function startCam() {
    if (S.noCheckins) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return showRes("err", "Camera not available here (HTTPS and a camera are required). Use the search box below.");
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false }).then(function (st) {
      door.stream = st; var v = door.node.querySelector("#dvideo"); v.srcObject = st; v.play();
      door.node.querySelector("#dcam").hidden = false; door.node.querySelector("#dstart").hidden = true; door.node.querySelector("#dstop").hidden = false;
      var cv = door.node.querySelector("#dcanvas"), ctx = cv.getContext("2d", { willReadFrequently: true });
      door.timer = setInterval(function () {
        if (!v.videoWidth || !window.jsQR) return;
        var sc = Math.min(1, 640 / v.videoWidth); cv.width = Math.round(v.videoWidth * sc); cv.height = Math.round(v.videoHeight * sc);
        ctx.drawImage(v, 0, 0, cv.width, cv.height);
        var img = ctx.getImageData(0, 0, cv.width, cv.height), res = window.jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
        if (res && res.data) handleCode(res.data);
      }, 200);
    }).catch(function () { showRes("err", "Camera blocked. Allow camera access in the browser, or use the search box."); });
  }
  function stopCam() {
    clearInterval(door.timer); door.timer = null;
    if (door.stream) door.stream.getTracks().forEach(function (t) { t.stop(); }); door.stream = null;
    if (!door.node) return;
    door.node.querySelector("#dcam").hidden = true; door.node.querySelector("#dstart").hidden = false; door.node.querySelector("#dstop").hidden = true;
  }
  function doorSearch() {
    var q = door.node.querySelector("#dsearch").value.trim().toLowerCase(), list = door.node.querySelector("#dlist");
    if (q.length < 2) { list.innerHTML = ""; return; }
    var hits = S.d.employees.filter(function (e) { return (e.name + " " + (e.email || "")).toLowerCase().indexOf(q) >= 0; }).slice(0, 6), ci = byId(S.d.checkins, "employee_id");
    list.innerHTML = hits.map(function (e) { return '<div class="switch"><span style="flex:1">' + esc(e.name) + '<small>' + esc(e.email || "") + '</small></span>' + (ci[e.id] ? '<span class="muted">in at ' + fmtTime(ci[e.id].checked_in_at) + '</span>' : '<button class="sm" data-ci="' + esc(e.id) + '">Check in</button>') + '</div>'; }).join("") || '<p class="muted">No match.</p>';
    list.querySelectorAll("[data-ci]").forEach(function (b) { b.onclick = function () { var e = S.d.employees.filter(function (x) { return x.id === b.getAttribute("data-ci"); })[0]; checkInEmployee(e).then(doorSearch); }; });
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
  setInterval(function () {
    if (!S.ok || !S.d || !S.d.settings || S.d.settings.auto_match === undefined || document.hidden) return;
    sb.rpc("admin_run_tick").then(function (r) { if (r && r.data && r.data !== "idle" && r.data !== "busy") loadAll(); }, function () {});
  }, 60000);
  window.__adminBoot = boot; window.__adminDoor = { handleCode: handleCode };
  boot();
})();
