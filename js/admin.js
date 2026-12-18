/* Energy Passport: admin page (Supabase Auth, admins only). */
(function () {
  "use strict";
  var cfg = window.APP_CONFIG || {}, EP = window.EP, root = document.getElementById("root");
  var sb = (window.supabase && cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : (window.__ADMIN_TEST_CLIENT || null);
  var S = { tab: "home", pf: "all", loginMsg: "", selGroup: null, user: null, ok: false, loading: true, d: null, msg: null, preview: { visit: null }, filter: "", busy: false };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var toastT;
  function msg(kind, text) {
    var el = document.getElementById("toast");
    if (!el) { el = document.createElement("div"); el.id = "toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    if (!text) { el.hidden = true; return; }
    el.className = "toast2 " + (kind === "err" ? "err" : "ok"); el.textContent = text; el.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(function () { el.hidden = true; }, kind === "err" ? 9000 : 4500);
  }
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
    return Promise.all([selectAll("employees"), selectAll("profiles"), selectAll("visit_prefs"), selectAll("visit_assignments"), selectAll("matches"), selectAll("visit_slots"), sb.from("settings").select("*").eq("id", 1).single(), selectAll("checkins").catch(function () { S.noCheckins = true; return []; }), selectAll("groups").catch(function () { S.noGroups = true; return []; }), selectAll("visit_scans").catch(function () { S.noGroups = true; return []; })])
      .then(function (r) {
        if (r[6].error) throw r[6].error;
        S.d = { checkins: r[7], groups: r[8], scans: r[9], employees: r[0], profiles: r[1], prefs: r[2], assigns: r[3], matches: r[4], slots: r[5].sort(function (a, b) { return a.id - b.id; }), features: r[6].data.features, settings: r[6].data };
        S.loading = false; render();
      });
  }
  function fail(e) { S.busy = false; msg("err", (e && e.message) || "Something went wrong"); }

  /* ---------- helpers ---------- */
  function appBase() { return (cfg.APP_URL || (location.origin + location.pathname.replace(/admin\.html$/, "index.html"))).replace(/#.*$/, ""); }
  function linkFor(e) { var b = appBase().replace(/index\.html$/, ""); if (!/\/$/.test(b)) b += "/"; return b + "?c=" + e.token; }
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

  var CHECK = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
  /* ---------- small UI helpers ---------- */
  function pl(kind, text) { return '<span class="pill ' + kind + '">' + text + '</span>'; }
  function card(title, sub, body, cls) { return '<section class="card2' + (cls ? " " + cls : "") + '">' + (title ? '<div class="ch"><h3>' + title + '</h3>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' : '') + body + '</section>'; }
  function intro(title, text) { return '<header class="pg"><h2>' + title + '</h2><p>' + text + '</p></header>'; }
  function callout(kind, html) { return '<div class="callout ' + kind + '">' + html + '</div>'; }
  function bar(v, t, label) { var p = t ? Math.min(100, Math.round(v / t * 100)) : 0; return '<div class="bar-row"><div class="bar" role="progressbar" aria-valuenow="' + v + '" aria-valuemin="0" aria-valuemax="' + t + '"><i style="width:' + p + '%"></i></div><span>' + label + '</span></div>'; }
  function goBtn(tab, label, cls, pf) { return '<button class="' + (cls || "ghost") + ' sm" data-goto="' + tab + '"' + (pf ? ' data-pf="' + pf + '"' : "") + '>' + label + '</button>'; }
  function expBtn(id, label, cls) { return '<button class="' + (cls || "ghost") + ' sm" data-export="' + id + '">' + label + '</button>'; }
  function sinceNow(ts) { return ts ? new Date(ts).toLocaleString() : "never"; }

  function stats() {
    var d = S.d, n = d.employees.length, sm = scanMap(), inside = 0, paired = {};
    Object.keys(sm).forEach(function (id) { if (sm[id]["in"] && !sm[id].out) inside++; });
    d.matches.forEach(function (m) { paired[m.employee_id] = 1; });
    return {
      n: n, complete: d.profiles.filter(function (p) { return EP.isComplete(p.answers); }).length, chosen: d.prefs.length,
      paired: Object.keys(paired).length, assigned: d.assigns.length, groups: (d.groups || []).length, grouped: d.employees.filter(function (e) { return e.group_id; }).length,
      door: d.checkins.length, inside: inside, F: d.features, am: (d.settings && d.settings.auto_match) || { enabled: true, min: 100, step: 50 }, hasAuto: !!(d.settings && d.settings.auto_match !== undefined)
    };
  }

  /* ---------- employee-app switches ---------- */
  var FEATS = {
    match_form: ["Energy Twin form", "Employees answer five short questions (after choosing their Be-One time, while that form is open). Turn off to lock their answers, for example after the deadline."],
    visit_form: ["Be-One time form", "Employees rank the three Be-One time options. Turn off to lock their choices."],
    match_result: ["Show Energy Twin", "Employees see who their Energy Twin is. Turn on when you want to reveal the matches. Once it is on, existing pairs no longer change."],
    show_info: ["Show programme, corners and floor plan", "Employees see the evening programme, the five corners and the floor plan. The content comes from js/content.js. Turn on when that content is final."],
    visit_result: ["Show Be-One time and group", "Employees see their Be-One time and their group. Turn on after you saved the assignment and imported the groups."]
  };
  function switches(keys) {
    return keys.map(function (k) {
      var on = !!S.d.features[k];
      return '<label class="tog"><input type="checkbox" data-feat="' + k + '"' + (on ? " checked" : "") + '><span class="sw"></span><span><b>' + FEATS[k][0] + '</b><small>' + FEATS[k][1] + '</small></span><span class="st">' + (on ? pl("ok", "On") : pl("dim", "Off")) + '</span></label>';
    }).join("");
  }

  /* ---------- login ---------- */
  function viewLogin() {
    return '<div class="login"><div><div class="eyebrow">Energy Passport</div><h1>Control room</h1></div><p class="muted" style="margin:0">Sign in with your admin account. This page is for organisers only; employees use their personal link.</p>' +
      '<div class="field"><label for="em">Email</label><input type="email" id="em" autocomplete="username"></div><div class="field"><label for="pw">Password</label><input type="password" id="pw" autocomplete="current-password"></div>' +
      (S.loginMsg ? '<div class="msg ' + (S.loginOk ? "ok" : "err") + '">' + esc(S.loginMsg) + '</div>' : '') + '<button id="login">Sign in</button><button class="ghost" id="forgot">Forgot password? Email me a link</button></div>';
  }
  function viewRecovery() {
    return '<div class="login"><div><div class="eyebrow">Energy Passport</div><h1>Set a new password</h1></div><p class="muted" style="margin:0">Signed in as <b>' + esc(S.user && S.user.email) + '</b>. Choose a new password (at least 8 characters).</p>' +
      '<div class="field"><label for="np1">New password</label><input type="password" id="np1" autocomplete="new-password"></div><div class="field"><label for="np2">Repeat password</label><input type="password" id="np2" autocomplete="new-password"></div>' +
      (S.loginMsg ? '<div class="msg err">' + esc(S.loginMsg) + '</div>' : '') + '<button id="setpw">Save password</button></div>';
  }
  function viewDenied() {
    return '<div class="login"><h1>No access</h1><p class="muted" style="margin:0">You are signed in as <b>' + esc(S.user && S.user.email) + '</b>, but this account is not an administrator yet. Add it in Supabase (SQL editor):</p>' +
      '<code style="display:block;padding:12px;border:1px solid var(--line);border-radius:10px;font-size:12px;white-space:pre-wrap">insert into public.admins (user_id) select id from auth.users where email = \'' + esc(S.user && S.user.email) + '\';</code><button class="ghost" id="logout">Sign out</button></div>';
  }

  /* ---------- Home ---------- */
  function viewHome(st) {
    var out = intro("Welcome to the control room", "From here you run the Be-One event: invite employees, collect their answers, pair them, give everyone a time, and check people in on the night. Work through the steps from top to bottom. Each step says what to do and shows when it is done.");
    var none = st.n === 0, F = st.F;
    var S1 = { done: pl("ok", "Done"), prog: pl("now", "In progress"), todo: pl("dim", "To do"), locked: pl("dim", "Start with step 1"), manual: pl("dim", "Your step") };
    var steps = [];
    steps.push({ t: "Add your employees", s: none ? "todo" : "done", p: none ? "Upload a CSV file with a name, first name and email for everyone. Each person automatically gets a personal link. There are no passwords." : st.n + " people added. Each has a personal link. Late joiners can be added with another CSV; existing emails are skipped.", a: goBtn("people", none ? "Add people" : "Open People", none ? "" : "ghost") });
    steps.push({ t: "Send everyone their personal link", s: none ? "locked" : "manual", p: "Download the list of links and send each person their own link, for example with a mail merge. The app does not send emails itself.", a: expBtn("links", "Download personal links") });
    steps.push({ t: "Employees fill in the two forms", s: none ? "locked" : (st.complete >= st.n && st.chosen >= st.n ? "done" : (st.complete + st.chosen > 0 ? "prog" : "todo")),
      p: "Each employee first ranks the three Be-One time options. Only then does the Energy Twin form open for them. Then they answer five short questions.", bars: [bar(st.complete, st.n, st.complete + " of " + st.n + " completed the Energy Twin form"), bar(st.chosen, st.n, st.chosen + " of " + st.n + " chose their Be-One time")],
      a: goBtn("people", "See who is missing", "ghost", "noform") });
    steps.push({ t: "Energy Twin pairs people automatically", s: none ? "locked" : (st.paired > 0 ? (st.paired >= st.complete && st.complete > 0 ? "done" : "prog") : (st.complete > 0 ? "prog" : "todo")),
      p: "Each employee is paired with one colleague who shares interests and goals. This starts by itself at " + st.am.min + " completed forms and is refreshed every " + st.am.step + " forms. You do not have to do anything.",
      bars: [st.paired > 0 ? bar(st.paired, st.complete || st.n, st.paired + " people paired") : bar(st.complete, st.am.min, st.complete + " of " + st.am.min + " completed forms needed to start")], a: goBtn("match", "Open Energy Twin") });
    steps.push({ t: "Give everyone a Be-One time and a group", s: none ? "locked" : (st.assigned >= st.n && st.n > 0 && st.grouped > 0 ? "done" : (st.assigned > 0 || st.grouped > 0 ? "prog" : "todo")),
      p: "When everyone has chosen, assign the times: everybody gets their highest-ranked option that still has room. Then put people in groups by importing a CSV.", bars: [bar(st.assigned, st.n, st.assigned + " of " + st.n + " have a time"), bar(st.grouped, st.n, st.grouped + " of " + st.n + " are in a group")],
      a: goBtn("slots", "Time slots") + goBtn("beone", "Be-One groups") });
    steps.push({ t: "Reveal the results to employees", s: none ? "locked" : (F.match_result && F.visit_result ? "done" : (F.match_result || F.visit_result ? "prog" : "todo")),
      p: "Employees only see their Energy Twin, Be-One time and group when you switch them on. Use the switches further down this page.", a: "" });
    steps.push({ t: "On the night: check-in and Be-One", s: none ? "locked" : (st.door > 0 ? "prog" : "todo"),
      p: "At the entrance, scan each guest's ticket QR. For the Be-One visits, mark on the group board when each group has arrived at Be-One and when it is back.", bars: [bar(st.door, st.n, st.door + " of " + st.n + " checked in"), '<div class="help">' + st.inside + ' people are inside Be-One right now.</div>'],
      a: goBtn("door", "Open Door") + goBtn("beone", "Open Be-One groups") });
    out += '<div class="steps2">' + steps.map(function (x, i) {
      return '<div class="step ' + (x.s === "done" ? "done" : x.s === "prog" ? "prog" : x.s === "locked" ? "locked" : "") + '"><div class="num">' + (x.s === "done" ? CHECK : (i + 1)) + '</div><div><h4>' + x.t + '</h4><p>' + x.p + '</p>' + (x.bars || []).join("") + (x.a ? '<div class="acts">' + x.a + '</div>' : '') + '</div><div class="state">' + S1[x.s] + '</div></div>';
    }).join("") + '</div>';
    out += '<h2 class="pg-h">What employees can do and see</h2>' + card("Forms", "What employees can fill in right now. Changes apply immediately in the employee app.", switches(["match_form", "visit_form"])) +
      card("Results", "What employees can see. Keep these off until the results are ready.", switches(["match_result", "visit_result"])) + card("Event information", "Content that does not depend on the forms.", switches(["show_info"]));
    out += '<details class="more"><summary>What do the terms mean?</summary><div class="in"><dl class="gl">' +
      '<dt>Personal link</dt><dd>A web address that is unique per employee. Opening it signs them in. Treat it like a password.</dd>' +
      '<dt>Energy Twin</dt><dd>The one colleague an employee is paired with, based on the answers in the form.</dd>' +
      '<dt>Time slot</dt><dd>One of the three Be-One visit times. Employees rank them; you assign one to each person.</dd>' +
      '<dt>Group</dt><dd>People who visit Be-One together. You fill in group names yourself via a CSV file.</dd>' +
      '<dt>Ticket QR</dt><dd>The QR code in the employee app that you scan at the entrance (Door).</dd></dl></div></details>';
    return out;
  }

  /* ---------- People ---------- */
  function viewPeople(st) {
    var d = S.d, prof = byId(d.profiles, "employee_id"), pref = byId(d.prefs, "employee_id"), asg = byId(d.assigns, "employee_id"), ci = byId(d.checkins, "employee_id"), slots = byId(d.slots), gById = byId(d.groups || []), eById = byId(d.employees);
    var mt = {}; d.matches.forEach(function (m) { (mt[m.employee_id] = mt[m.employee_id] || []).push(m.partner_id); });
    var q = S.filter.toLowerCase();
    var rows = d.employees.filter(function (e) {
      if (q && (e.name + " " + (e.email || "")).toLowerCase().indexOf(q) < 0) return false;
      if (S.pf === "noform") return !(prof[e.id] && EP.isComplete(prof[e.id].answers));
      if (S.pf === "notime") return !pref[e.id];
      return true;
    });
    var out = intro("People", "Everyone who can open the app. There are no passwords: each person gets a personal link. Add people here, then send them their links.");
    out += card("1. Add people", "Upload a CSV file. Existing email addresses are skipped, so you can safely upload again when someone joins late. If the file has a first_name column, existing people are updated with it.",
      '<div class="row"><label class="btn sm">Choose CSV file<input type="file" id="csv" accept=".csv,text/csv" hidden></label><button class="ghost sm" id="tpl">Download an example file</button></div>' +
      '<p class="help">Columns: <b>name</b> and <b>email</b> are required, <b>first_name</b> (what the app shows), <b>role</b>, <b>linkedin</b> and <b>linkedin</b> are optional. Comma or semicolon both work.</p>');
    out += card("2. Send personal links", "Each person needs their own link to open the app. Download the list and send the links yourself, for example with a mail merge.",
      '<div class="row">' + expBtn("links", "Download personal links (CSV)", "") + expBtn("qr", "Open printable QR sheet") + '</div><p class="help">The QR sheet is a print page with every ticket QR code. Use it as a backup for people who cannot open their phone.</p>');
    out += card("Everyone (" + d.employees.length + ")", "See at a glance who still has to do something.",
      '<div class="row" style="margin-bottom:12px"><input type="text" id="filter" placeholder="Search name or email" aria-label="Search name or email" value="' + esc(S.filter) + '" style="max-width:280px">' +
      '<div class="chips">' + [["all", "Everyone"], ["noform", "Energy Twin form not done"], ["notime", "Be-One time not chosen"]].map(function (c) { return '<button class="chip' + ((S.pf || "all") === c[0] ? " act" : "") + '" data-pf="' + c[0] + '">' + c[1] + '</button>'; }).join("") + '</div></div>' +
      (d.employees.length === 0 ? '<div class="empty"><b>No people yet</b>Upload a CSV file above to add your employees.</div>' :
        '<div class="scroll"><table><thead><tr><th>Person</th><th>Energy Twin form</th><th>Be-One time chosen</th><th>Assigned time</th><th>Group</th><th>Energy Twin</th><th>Checked in</th><th>Link</th></tr></thead><tbody>' +
        rows.slice(0, 300).map(function (e) {
          var p = prof[e.id], done = p && EP.isComplete(p.answers), a = asg[e.id], ms = (mt[e.id] || []).map(function (id) { return eById[id] ? eById[id].name : "?"; }).join(", ");
          return '<tr><td>' + esc(e.name) + '<small>' + esc(e.email || "") + (e.role ? " · " + esc(e.role) : "") + '</small></td><td>' + (done ? pl("ok", "Done") : pl("dim", "Not yet")) + '</td><td>' + (pref[e.id] ? pl("ok", "Chosen") : pl("dim", "Not yet")) + '</td><td>' + (a && slots[a.slot_id] ? esc(slots[a.slot_id].label) : "–") + '</td><td>' + (e.group_id && gById[e.group_id] ? esc(gById[e.group_id].name) : "–") + '</td><td>' + esc(ms || "–") + '</td><td>' + (ci[e.id] ? fmtTime(ci[e.id].checked_in_at) : "–") + '</td><td><button class="ghost sm" data-copy="' + esc(e.id) + '">Copy link</button></td></tr>';
        }).join("") + '</tbody></table></div><p class="help">Showing ' + Math.min(rows.length, 300) + ' of ' + rows.length + (rows.length > 300 ? ". Use the search box to find someone." : "") + '</p>'));
    return out;
  }

  /* ---------- Energy Twin ---------- */
  function viewMatch(st) {
    var d = S.d, cs = d.settings || {}, am = st.am, eById = byId(d.employees);
    var out = intro("Energy Twin", "Each employee is paired with one colleague who has similar interests and goals, based on their answers. Pairing is automatic: you only set when it starts and decide when employees may see their match.");
    if (!st.hasAuto) return out + callout("warn", "Automatic matching is not installed yet. In Supabase, run <b>supabase/migration-automatch.sql</b> (SQL editor), then press Refresh.");
    var mn = am.min || 100, stp = Math.max(1, am.step || 50), next = st.complete < mn ? mn : mn + (Math.floor((st.complete - mn) / stp) + 1) * stp;
    out += card("Status", null,
      '<div class="tiles" style="margin-bottom:8px"><div class="tile"><div class="n">' + st.complete + '</div><div class="l">completed the form</div></div><div class="tile"><div class="n">' + Math.floor(st.paired / 1) + '</div><div class="l">people paired</div></div><div class="tile"><div class="n">' + next + '</div><div class="l">next automatic pairing at</div></div></div>' +
      (st.complete < mn ? bar(st.complete, mn, st.complete + " of " + mn + " completed forms needed to start") : bar(st.complete - mn + stp - ((st.complete - mn) % stp), stp, "")) +
      '<p class="help">Last run: ' + (cs.match_last_at ? sinceNow(cs.match_last_at) + " &middot; " + esc(cs.match_last_info || "") : "never") + (cs.match_requested ? " &middot; a run was requested and starts within a minute" : "") + '</p>' +
      (am.enabled === false ? callout("warn", "Automatic pairing is switched <b>off</b>. Nothing is paired until you press &ldquo;Run matching now&rdquo; or switch it on below.") : ""));
    out += card("Show to employees", null, switches(["match_result"]) + callout("info", st.F.match_result ? "Energy Twin is <b>visible</b>. Existing pairs stay fixed. People who fill in the form later are paired with each other automatically." : "Energy Twin is <b>hidden</b>. Until you reveal it, every automatic run pairs everybody again from scratch to get the best overall result. Once you reveal it, the pairs are locked."));
    out += card("Settings", "You normally never need to change these.",
      '<div class="fields"><div class="field"><label for="ammin">Start pairing at</label><input type="text" id="ammin" inputmode="numeric" value="' + mn + '"><small>completed forms</small></div>' +
      '<div class="field"><label for="amstep">Pair again every</label><input type="text" id="amstep" inputmode="numeric" value="' + stp + '"><small>extra completed forms</small></div>' +
      '<label class="tog" style="border:0;padding:0"><input type="checkbox" id="amon"' + (am.enabled === false ? "" : " checked") + '><span class="sw"></span><span><b>Automatic pairing</b></span></label></div>' +
      '<div class="row" style="margin-top:14px"><button class="sm" id="amsave">Save settings</button><button class="ghost sm" id="amrun">Run matching now</button></div>' +
      '<p class="help">&ldquo;Run matching now&rdquo; pairs right away, even below the start number. ' + (st.F.match_result ? "Because Energy Twin is visible, it only pairs people who have no match yet. To re-pair everybody, hide Energy Twin first." : "It re-pairs everybody from scratch.") + '</p>');
    var pairs = d.matches.filter(function (m) { return m.employee_id < m.partner_id; });
    out += card("Pairs (" + pairs.length + ")", "&ldquo;Fit&rdquo; shows how well two people's answers match (0&ndash;100%). &ldquo;In common&rdquo; lists the answers they share.",
      (pairs.length ? '<div class="scroll"><table><thead><tr><th>Person A</th><th>Person B</th><th>Fit</th><th>In common</th></tr></thead><tbody>' + pairs.slice(0, 300).map(function (m) { return '<tr><td>' + esc((eById[m.employee_id] || {}).name) + '</td><td>' + esc((eById[m.partner_id] || {}).name) + '</td><td>' + pct(+m.score) + '</td><td>' + esc((m.shared || []).map(labelOf).join(", ")) + '</td></tr>'; }).join("") + '</tbody></table></div>' : '<div class="empty"><b>No pairs yet</b>Pairs appear here once matching has run.</div>') +
      '<div class="row" style="margin-top:12px">' + expBtn("matches", "Download Energy Twins (CSV)") + '</div>');
    return out;
  }

  /* ---------- Time slots ---------- */
  function viewSlots(st) {
    var d = S.d, pv = S.preview.visit, demand = {}, cnt = {};
    d.slots.forEach(function (s) { demand[s.id] = [0, 0, 0]; });
    d.prefs.forEach(function (p) { (p.ranking || []).forEach(function (sid, i) { if (demand[sid] && i < 3) demand[sid][i]++; }); });
    d.assigns.forEach(function (a) { cnt[a.slot_id] = (cnt[a.slot_id] || 0) + 1; });
    var totalCap = d.slots.reduce(function (a, s) { return a + s.capacity; }, 0);
    var out = intro("Be-One time slots", "Employees rank the three Be-One visit times from most to least convenient. When everyone has chosen, assign the times: everybody gets their highest-ranked option that still has room.");
    out += card("1. Check the times and capacity", "Edit the text employees see and how many people fit in each slot.",
      '<div class="scroll" style="max-height:none"><table><thead><tr><th>Option</th><th>Time shown to employees</th><th>Max people</th><th>1st choice of</th><th>2nd choice of</th><th>3rd choice of</th><th>Assigned now</th>' + (pv ? '<th>If you save the preview</th>' : '') + '</tr></thead><tbody>' +
      d.slots.map(function (s) { return '<tr><td>Option ' + s.id + '</td><td><div class="field"><input type="text" data-slotlabel="' + s.id + '" aria-label="Time for option ' + s.id + '" value="' + esc(s.label) + '"></div></td><td><div class="field" style="min-width:90px"><input type="text" inputmode="numeric" data-slotcap="' + s.id + '" aria-label="Max people for option ' + s.id + '" value="' + s.capacity + '"></div></td><td>' + demand[s.id][0] + '</td><td>' + demand[s.id][1] + '</td><td>' + demand[s.id][2] + '</td><td>' + (cnt[s.id] || 0) + '</td>' + (pv ? '<td><b>' + (pv.count[s.id] || 0) + '</b></td>' : '') + '</tr>'; }).join("") + '</tbody></table></div>' +
      '<p class="help">&ldquo;1st choice of&rdquo; counts how many employees put this option first. ' + st.chosen + ' of ' + st.n + ' employees have chosen so far.</p>' +
      (totalCap < st.n ? callout("warn", "Total capacity (" + totalCap + ") is lower than the number of employees (" + st.n + "). Raise the capacity so everyone fits.") : "") +
      '<div class="row" style="margin-top:12px"><button class="sm" id="saveslots">Save times and capacity</button></div>');
    out += card("2. Assign a time to everyone", "First look at a preview. Nothing is saved until you press &ldquo;Save this assignment&rdquo;. You can preview as often as you like.",
      '<div class="row"><button class="sm" id="runvisit">Preview assignment</button>' + (pv ? '<button class="sm" id="savevisit">Save this assignment</button><button class="ghost sm" id="discardvisit">Discard preview</button>' : '') + '</div>' +
      (pv ? callout("info", "<b>Preview (not saved yet):</b> " + pv.rankHit[1] + " people get their 1st choice, " + pv.rankHit[2] + " their 2nd and " + pv.rankHit[3] + " their 3rd. " + pv.noPreference + " had not chosen and are placed where there is room. " + pv.unassigned.length + " have no time.") : '') +
      (d.assigns.length ? '<p class="help">Saved assignment: ' + d.assigns.length + ' of ' + st.n + ' people have a time.</p>' : '<p class="help">No assignment saved yet.</p>'));
    out += card("3. Show the time to employees", null, switches(["visit_form", "visit_result"]) + '<p class="help">Turn the form off to lock choices before assigning. Turn on &ldquo;Show Be-One time&rdquo; after saving the assignment and importing the groups.</p>');
    out += card("Download", null, '<div class="row">' + expBtn("visit", "Download times and groups (CSV)") + '</div><p class="help">One row per person with their assigned time, their three choices and their group. You can fill in the group column and import it back in <b>Be-One groups</b>.</p>');
    return out;
  }

  /* ---------- Door ---------- */
  function viewDoor(st) {
    var out = intro("Door check-in", "Use this on a phone or tablet at the entrance. Scan the ticket QR code that guests show in their app. The guest's name appears so you can welcome them.");
    out += '<div id="doorbox"></div>' + card("Recently checked in", null, '<div id="doorrecent"></div>');
    out += card("After the event", null, '<div class="row">' + expBtn("attendance", "Download attendance (CSV)") + '</div><p class="help">Everyone with yes or no, and the check-in time.</p>');
    return out;
  }
  function renderRecent() {
    var box = root.querySelector("#doorrecent"); if (!box || !S.d) return;
    var eb = byId(S.d.employees), list = S.d.checkins.slice().sort(function (a, b) { return a.checked_in_at < b.checked_in_at ? 1 : -1; }).slice(0, 8);
    box.innerHTML = list.length ? '<table><tbody>' + list.map(function (c) { return '<tr><td>' + esc((eb[c.employee_id] || {}).name) + '</td><td style="text-align:right;color:var(--mut)">' + fmtTime(c.checked_in_at) + '</td></tr>'; }).join("") + '</tbody></table>' : '<div class="empty"><b>Nobody yet</b>Checked-in guests appear here.</div>';
  }

  /* ---------- Notifications ---------- */
  var NT_TPL = [
    ["Time to go to Be-One", "Het is tijd om naar Be-One te gaan."],
    ["Visit starts soon", "Je bezoek aan Be-One begint binnenkort. Maak je klaar!"],
    ["Event reminder", "Vandaag is het zover: Strategy Briefing! Toon je QR-code aan de inkom."]
  ];
  function ntState() { if (!S.nt) S.nt = { target: "all", title: "Be-One", body: "" }; return S.nt; }
  function parseTarget(v) { var m = /^([gs]):(\d+)$/.exec(v || ""); return m ? { type: m[1] === "g" ? "group" : "slot", id: +m[2] } : { type: "all" }; }
  function pushCall(target, title, body, dry) {
    if (!sb.functions) return Promise.reject(new Error("Notifications need the live Supabase project."));
    return sb.functions.invoke("push-send", { body: { target: target, title: title, body: body, dry: !!dry } }).then(function (r) {
      var d = r.data;
      if (!r.error && d && d.ok) return d;
      var ctx = r.error && r.error.context, st = ctx && ctx.status;
      var read = ctx && typeof ctx.json === "function" ? ctx.json().catch(function () { return null; }) : Promise.resolve(d);
      return read.then(function (b) {
        var code = (b && (b.error || b.message)) || "", hint = (b && b.hint) || "";
        var m = code === "not_configured" ? "The VAPID secrets are missing in Supabase (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT)."
          : code === "not_admin" ? "This account is not an admin."
          : st === 404 ? "The function push-send was not found. Deploy it in Supabase > Edge Functions with exactly that name."
          : st === 401 ? "Supabase refused the request (401). Sign out and in again. If it stays, check the Verify JWT setting of push-send."
          : !st ? "Could not reach the function push-send. Most likely it is not deployed yet, or it has a different name (Supabase > Edge Functions)."
          : "Could not send (HTTP " + st + (code ? ", " + code : "") + ")" + (hint ? ": " + hint : "") + ". See Supabase > Edge Functions > push-send > Logs.";
        throw new Error(m);
      });
    });
  }
  function sendPush(target, title, body, label) {
    pushCall(target, title, body, true).then(function (d) {
      if (!d.devices) return msg("err", "Nobody in " + label + " has turned on notifications yet.");
      if (!window.confirm("Send to " + d.people + " people (" + d.devices + " phones) in " + label + "?\n\n" + title + "\n" + body)) return;
      return pushCall(target, title, body, false).then(function (r) { msg("ok", "Sent to " + r.sent + " phones" + (r.failed ? ", " + r.failed + " failed" : "") + (r.removed ? " (" + r.removed + " old devices removed)" : "") + "."); });
    }).catch(fail);
  }
  function viewNotify() {
    var n = ntState(), groups = S.d.groups.slice().sort(function (a, b) { return a.name.localeCompare(b.name, undefined, { numeric: true }); });
    var opt = function (v, l) { return '<option value="' + v + '"' + (n.target === v ? " selected" : "") + '>' + esc(l) + '</option>'; };
    var out = intro("Notifications", "Send a message to the phones of employees who turned on notifications in the app. Use it for reminders and for \u201cit is time to go to Be-One\u201d. It appears on their lock screen. Only people who turned it on can receive it, so send important news by email as well.");
    out += card("Send a notification", "You see how many phones it reaches before anything is sent.",
      '<div class="field"><label for="nt">Send to</label><select id="nt">' + opt("all", "Everyone") +
      (groups.length ? '<optgroup label="One group">' + groups.map(function (g) { return opt("g:" + g.id, g.name); }).join("") + '</optgroup>' : '') +
      '<optgroup label="One time slot">' + S.d.slots.map(function (x) { return opt("s:" + x.id, x.label); }).join("") + '</optgroup></select></div>' +
      '<div class="field"><label for="ntitle">Title</label><input type="text" id="ntitle" maxlength="60" value="' + esc(n.title) + '"></div>' +
      '<div class="field"><label for="nbody">Message (Dutch, up to 140 characters)</label><textarea id="nbody" rows="3" maxlength="140">' + esc(n.body) + '</textarea></div>' +
      '<div class="row" style="margin-bottom:12px">' + NT_TPL.map(function (x, i) { return '<button class="ghost sm" data-tpl="' + i + '">' + esc(x[0]) + '</button>'; }).join("") + '</div>' +
      '<div class="row"><button id="nsend">Send notification</button></div>' +
      '<p class="help">The templates fill in the message in Dutch. You can change the text before sending.</p>');
    return out;
  }

  /* ---------- Be-One groups ---------- */
  function groupSetup() {
    return card("Set up groups", "Groups are people who visit Be-One together. You decide the groups yourself and import them from a CSV file.",
      '<ol style="margin:0 0 12px;padding-left:20px;color:var(--mut)"><li>Download &ldquo;Times and groups (CSV)&rdquo; from the Time slots tab, or the example file below.</li><li>Fill in the <b>group</b> column with a name per person, for example Group 1.</li><li>Import the file here. New group names are created automatically.</li></ol>' +
      '<div class="row"><label class="btn sm">Import groups (CSV)<input type="file" id="gcsv" accept=".csv,text/csv" hidden></label>' + expBtn("visit", "Download times and groups (CSV)") + '<button class="ghost sm" id="gtpl">Download an example file</button>' + (S.d.groups.length ? '<button class="danger sm" id="gclear">Remove all groups</button>' : '') + '</div>' +
      '<p class="help">The file needs the columns <b>email</b> and <b>group</b>; other columns are ignored. An empty group removes that person from their group.</p>');
  }
  function viewBeone(st) {
    var out = intro("Be-One groups", "Follow where each group is during the visit. When a group leaves for Be-One, press <b>All arrived</b> on its row. When it is back, press <b>All back</b>. <b>Reset</b> undoes a mistake. The board updates by itself.");
    if (S.noGroups) out += callout("warn", "Groups are not installed yet. In Supabase, run <b>supabase/migration-groups.sql</b> (SQL editor), then press Refresh.");
    var hasGroups = S.d.groups.length > 0;
    if (!hasGroups) out += groupSetup();
    out += '<h2 class="pg-h">Group board</h2><div id="gboard"></div>';
    if (hasGroups) out += '<details class="more" style="margin-top:16px"><summary>Manage groups</summary><div class="in">' + groupSetup().replace('class="card2"', 'class="card2" style="border:0;padding:0"') + '</div></details>';
    return out;
  }

  /* ---------- Downloads ---------- */
  function exportsDef() {
    var d = S.d, eb = byId(d.employees), sl = byId(d.slots), pr = byId(d.prefs, "employee_id"), as = byId(d.assigns, "employee_id"), gb = byId(d.groups || []), c = byId(d.checkins, "employee_id");
    return [
      { id: "links", title: "Personal links", file: "personal-links.csv", n: d.employees.length, unit: "people",
        what: "One row per employee with their unique code and personal link.", use: "Send each person their link, for example with a mail merge in Outlook or Mailchimp.", cols: ["name", "first_name", "email", "code", "link"],
        rows: function () { return [["name", "first_name", "email", "code", "link"]].concat(d.employees.map(function (e) { return [e.name, e.first_name || "", e.email, e.token, linkFor(e)]; })); } },
      { id: "qr", title: "Printable QR sheet", print: true, n: d.employees.length, unit: "QR codes",
        what: "A print page with the ticket QR code and name of every employee.", use: "A backup for people who cannot open their phone, or for printed badges. Opens in a new tab; press Print there.", cols: [] },
      { id: "visit", title: "Times and groups", file: "visit-slots.csv", n: d.employees.length, unit: "people",
        what: "One row per person: their assigned Be-One time, their three choices and their group.", use: "Check who goes when, or fill in the group column and import the file again in Be-One groups.", cols: ["name", "email", "role", "assigned_slot", "choice_1", "choice_2", "choice_3", "group"],
        rows: function () {
          var lab = function (id) { return sl[id] ? "Option " + id + " (" + sl[id].label + ")" : ""; };
          var rows = d.employees.slice().sort(function (a, b) { var x = as[a.id] ? as[a.id].slot_id : 99, y = as[b.id] ? as[b.id].slot_id : 99; return x - y || a.name.localeCompare(b.name); });
          return [["name", "email", "role", "assigned_slot", "choice_1", "choice_2", "choice_3", "group"]].concat(rows.map(function (e) { var r = pr[e.id] ? pr[e.id].ranking : []; return [e.name, e.email, e.role || "", as[e.id] ? lab(as[e.id].slot_id) : "", lab(r[0]), lab(r[1]), lab(r[2]), e.group_id && gb[e.group_id] ? gb[e.group_id].name : ""]; }));
        } },
      { id: "matches", title: "Energy Twins", file: "energy-twins.csv", n: d.matches.length, unit: "rows",
        what: "Who is paired with whom, how well they fit and what they have in common.", use: "Overview for the organisers. One row per person; someone in a group of three has two rows.", cols: ["name", "email", "energy_twin", "energy_twin_email", "fit", "in_common"],
        rows: function () { return [["name", "email", "energy_twin", "energy_twin_email", "fit", "in_common"]].concat(d.matches.map(function (m) { var a = eb[m.employee_id], b = eb[m.partner_id]; return [a.name, a.email, b.name, b.email, Math.round(Math.sqrt(m.score || 0) * 100) + "%", (m.shared || []).map(labelOf).join("; ")]; })); } },
      { id: "attendance", title: "Attendance", file: "attendance.csv", n: d.employees.length, unit: "people",
        what: "Everyone with yes or no for checked in, and the time they were scanned at the door.", use: "See who came, for example for the follow-up after the event.", cols: ["name", "email", "checked_in", "time"],
        rows: function () { return [["name", "email", "checked_in", "time"]].concat(d.employees.map(function (e) { return [e.name, e.email, c[e.id] ? "yes" : "no", c[e.id] ? c[e.id].checked_in_at : ""]; })); } },
      { id: "groups", title: "Group timing at Be-One", file: "groups-status.csv", n: d.groups.length, unit: "groups",
        what: "One row per group: members, how many checked in, arrived at Be-One and returned, status and times.", use: "See how long each group was at Be-One, or evaluate the flow afterwards.", cols: ["group", "slot", "members", "door_checked_in", "arrived", "back", "status", "first_arrival", "last_back"],
        rows: function () { var sm = scanMap(); return [["group", "slot", "members", "door_checked_in", "arrived", "back", "status", "first_arrival", "last_back"]].concat(d.groups.map(function (g) { var i = groupInfo(g, sm); return [g.name, i.slot && sl[i.slot] ? sl[i.slot].label : "", i.M, i.door, i.A, i.R, STATUS[i.status][0], i.firstIn || "", i.lastOut || ""]; })); } }
    ];
  }
  function viewDownloads() {
    var out = intro("Downloads", "Everything you can take out of the app. Files are CSV and open in Excel: each column sits in its own cell.");
    out += exportsDef().map(function (x) {
      return '<section class="card2"><div class="exp"><div><h3>' + x.title + '</h3><p>' + x.what + '</p><p class="use"><b>Use it for:</b> ' + x.use + '</p>' + (x.cols.length ? '<div class="cols" aria-label="Columns">' + x.cols.map(function (c) { return '<code>' + c + '</code>'; }).join("") + '</div>' : '') + '</div>' +
        '<div style="text-align:right"><button class="sm" data-export="' + x.id + '">' + (x.print ? "Open print page" : "Download CSV") + '</button><div class="help" style="margin-top:6px">' + x.n + ' ' + x.unit + '</div></div></div></section>';
    }).join("");
    return out;
  }

  /* ---------- main view ---------- */
  var TABGROUPS = [["", [["home", "Home"]]], ["Before the event", [["people", "People"], ["match", "Energy Twin"], ["slots", "Time slots"]]], ["On the night", [["door", "Door"], ["beone", "Be-One groups"], ["notify", "Notifications"]]], ["Anytime", [["downloads", "Downloads"]]]];
  function viewMain() {
    var st = stats();
    var badges = { people: st.n, match: st.paired || "", slots: st.assigned || "", door: st.door || "", beone: st.groups || "" };
    var nav = '<div class="navwrap"><div class="anav" role="tablist" aria-label="Sections">' + TABGROUPS.map(function (g) {
      return '<div class="ngroup"><div class="cap">' + g[0] + '</div><div class="tr">' + g[1].map(function (t) { return '<button role="tab" aria-selected="' + (S.tab === t[0]) + '" class="tabbtn' + (S.tab === t[0] ? " act" : "") + '" data-atab="' + t[0] + '">' + t[1] + (badges[t[0]] ? '<span class="badge">' + badges[t[0]] + '</span>' : '') + '</button>'; }).join("") + '</div></div>';
    }).join("") + '</div></div>';
    var head = '<div class="top"><div><div class="eyebrow">Be-One &middot; Feel the Energy</div><h1>Control room</h1></div><div class="row"><span class="who">' + esc(S.user && S.user.email) + '</span><button class="ghost sm" id="refresh">Refresh data</button><button class="ghost sm" id="logout">Sign out</button></div></div>';
    var views = { home: viewHome, people: viewPeople, match: viewMatch, slots: viewSlots, door: viewDoor, beone: viewBeone, notify: viewNotify, downloads: viewDownloads };
    return head + nav + '<main class="page">' + (views[S.tab] || viewHome)(st) + '</main>';
  }
  function render() { root.innerHTML = S.loading ? '<div class="loading"><div class="eyebrow">Loading…</div></div>' : !S.user ? viewLogin() : S.recovery ? viewRecovery() : !S.ok ? viewDenied() : viewMain(); bind(); }

  /* ---------- actions ---------- */
  function runExport(id) {
    var x = exportsDef().filter(function (e) { return e.id === id; })[0]; if (!x) return;
    if (x.print) {
      if (!window.EPQR) return msg("err", "QR library not loaded.");
      var w = window.open("", "_blank"); if (!w) return msg("err", "Allow pop-ups to open the printable sheet.");
      var cells = S.d.employees.map(function (e) { return '<div class="c">' + window.EPQR.svg(linkFor(e), { margin: 1 }) + '<div class="n">' + esc(e.name) + '</div></div>'; }).join("");
      w.document.write('<!DOCTYPE html><title>QR codes</title><style>body{font-family:Arial,sans-serif;margin:16px}.g{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}.c{border:1px solid #ccc;padding:8px;text-align:center;break-inside:avoid}.c svg{width:100%;height:auto}.n{font-size:13px;margin-top:4px}@media print{button{display:none}}</style><button onclick="print()">Print</button><div class="g">' + cells + '</div>');
      w.document.close(); return;
    }
    download(x.file, toCsv(x.rows())); msg("ok", "Downloaded " + x.file);
  }
  function bind() {
    var one = function (s) { return root.querySelector(s); }, all = function (s) { return root.querySelectorAll(s); };
    var on = function (s, fn) { var el = one(s); if (el) el.onclick = fn; };
    on("#login", function () {
      sb.auth.signInWithPassword({ email: one("#em").value.trim(), password: one("#pw").value }).then(function (r) { if (r.error) { S.loginMsg = r.error.message; return render(); } S.loginMsg = ""; S.loginOk = false; boot(); });
    });
    var nts = function (id, k) { var el = one(id); if (el) el.oninput = el.onchange = function () { ntState()[k] = el.value; }; };
    nts("#nt", "target"); nts("#ntitle", "title"); nts("#nbody", "body");
    all("[data-tpl]").forEach(function (b) { b.onclick = function () { var x = NT_TPL[+b.getAttribute("data-tpl")]; var n = ntState(); n.title = "Be-One"; n.body = x[1]; render(); }; });
    on("#nsend", function () {
      var n = ntState(); if (!n.body.trim()) return msg("err", "Write a message first.");
      var lab = n.target === "all" ? "everyone" : (one("#nt").selectedOptions[0] || {}).textContent;
      sendPush(parseTarget(n.target), n.title.trim() || "Be-One", n.body.trim(), lab);
    });
    on("#forgot", function () {
      var em = (one("#em").value || "").trim();
      if (!em) { S.loginOk = false; S.loginMsg = "Type your email address first, then press this button again."; return render(); }
      sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + location.pathname }).then(function (r) {
        S.loginOk = !r.error; S.loginMsg = r.error ? r.error.message : "If this address has an account, a link to set a new password is on its way."; render();
      });
    });
    on("#setpw", function () {
      var a = one("#np1").value, b = one("#np2").value;
      if (a.length < 8) { S.loginMsg = "Use at least 8 characters."; return render(); }
      if (a !== b) { S.loginMsg = "The two passwords are not the same."; return render(); }
      sb.auth.updateUser({ password: a }).then(function (r) {
        if (r.error) { S.loginMsg = r.error.message; return render(); }
        S.loginMsg = ""; S.recovery = false; try { history.replaceState(null, "", location.pathname); } catch (e) {}
        S.loading = true; render(); boot();
      });
    });
    on("#logout", function () { stopAll(); sb.auth.signOut().then(function () { S.user = null; S.ok = false; S.d = null; render(); }); });
    on("#refresh", function () { loadAll().then(function () { msg("ok", "Data refreshed."); }, fail); });
    all("[data-atab]").forEach(function (b) { b.onclick = function () { stopAll(); S.tab = b.getAttribute("data-atab"); render(); window.scrollTo(0, 0); }; });
    all("[data-goto]").forEach(function (b) { b.onclick = function () { stopAll(); S.tab = b.getAttribute("data-goto"); if (b.hasAttribute("data-pf")) S.pf = b.getAttribute("data-pf"); render(); window.scrollTo(0, 0); }; });
    all(".chip[data-pf]").forEach(function (b) { b.onclick = function () { S.pf = b.getAttribute("data-pf"); render(); }; });
    all("[data-export]").forEach(function (b) { b.onclick = function () { runExport(b.getAttribute("data-export")); }; });
    all("[data-feat]").forEach(function (c) {
      c.onchange = function () {
        var f = Object.assign({}, S.d.features), k = c.getAttribute("data-feat"); f[k] = c.checked;
        sb.from("settings").update({ features: f }).eq("id", 1).then(function (r) { if (r.error) { c.checked = !c.checked; return fail(r.error); } S.d.features = f; render(); msg("ok", FEATS[k][0] + (c.checked ? " is now on." : " is now off.")); }, fail);
      };
    });
    var fl = one("#filter"); if (fl) fl.oninput = function () { S.filter = fl.value; var pos = fl.selectionStart; render(); var n = one("#filter"); n.focus(); n.setSelectionRange(pos, pos); };
    all("[data-copy]").forEach(function (b) { b.onclick = function () { var e = S.d.employees.filter(function (x) { return x.id === b.getAttribute("data-copy"); })[0]; var l = linkFor(e); (navigator.clipboard ? navigator.clipboard.writeText(l) : Promise.reject()).then(function () { msg("ok", "Link copied for " + e.name); }, function () { window.prompt("Copy this link", l); }); }; });
    on("#tpl", function () { download("employees-example.csv", toCsv([["name", "first_name", "email", "role", "linkedin"], ["PEETERS Kris", "Kris", "kris.peeters@unitedconsulting.be", "", ""], ["LOMBAERTS Katleen", "Katleen", "katleen.lombaerts@unitedconsulting.be", "", ""], ["LIEVENS Véronique", "Véronique", "veronique.lievens@unitedconsulting.be", "", ""], ["YERNAUX Anouk", "Anouk", "anouk.yernaux@unitedconsulting.be", "", ""], ["FÉRANGE Evelyne", "Evelyne", "evelyne.ferange@unitedconsulting.be", "", ""], ["DESMEDT Elke", "Elke", "elke.desmedt@unitedconsulting.be", "", ""], ["ANNECOUR Stéphanie", "Stéphanie", "stephanie.annecour@unitedconsulting.be", "", ""], ["STEVENS Kristof", "Kristof", "kristof.stevens@unitedconsulting.be", "", ""], ["ROBBERECHTS Ingrid", "Ingrid", "ingrid.robberechts@unitedconsulting.be", "", ""], ["LUCAS Yannick", "Yannick", "yannick.lucas@unitedconsulting.be", "", ""], ["BAETEN Jeroen", "Jeroen", "jeroen.baeten@unitedconsulting.be", "", ""], ["PEERS Tanguy", "Tanguy", "tanguy.peers@unitedconsulting.be", "", ""], ["MONSIEUR Jens", "Jens", "jens.monsieur@unitedconsulting.be", "", ""], ["DE BRUYN Jasper", "Jasper", "jasper.debruyn@unitedconsulting.be", "", ""], ["LEON Kirsten", "Kirsten", "kirsten.leon@unitedconsulting.be", "", ""], ["JAEKEN Wannes", "Wannes", "wannes.jaeken@unitedconsulting.be", "", ""], ["THIRY Elke", "Elke", "elke.thiry@unitedconsulting.be", "", ""], ["SCHELFHOUT Sibren", "Sibren", "sibren.schelfhout@unitedconsulting.be", "", ""]])); });
    var csv = one("#csv"); if (csv) csv.onchange = function () { if (csv.files[0]) importCsv(csv.files[0]); };

    on("#saveslots", function () {
      var ups = S.d.slots.map(function (s) { var cap = parseInt(one('[data-slotcap="' + s.id + '"]').value, 10); return { id: s.id, label: one('[data-slotlabel="' + s.id + '"]').value.trim(), capacity: isNaN(cap) || cap < 0 ? s.capacity : cap }; });
      sb.from("visit_slots").upsert(ups).then(function (r) { if (r.error) return fail(r.error); S.preview.visit = null; loadAll().then(function () { msg("ok", "Times and capacity saved."); }, fail); }, fail);
    });
    on("#runvisit", function () {
      var slots = S.d.slots.map(function (s) { var cap = parseInt(one('[data-slotcap="' + s.id + '"]').value, 10); return { id: s.id, capacity: isNaN(cap) ? s.capacity : cap }; });
      var prefs = byId(S.d.prefs, "employee_id");
      var people = S.d.employees.map(function (e) { return { id: e.id, ranking: prefs[e.id] ? prefs[e.id].ranking : null }; });
      S.preview.visit = EP.assignVisits(people, slots, EP.mulberry32(Math.floor(Math.random() * 1e9))); S.preview.visit.slots = slots; render();
    });
    on("#discardvisit", function () { S.preview.visit = null; render(); });
    on("#savevisit", function () {
      var pv = S.preview.visit, rows = Object.keys(pv.assign).map(function (id) { return { employee_id: id, slot_id: pv.assign[id] }; });
      if (!window.confirm("Save this assignment for " + rows.length + " people? It replaces the saved assignment" + (S.d.assigns.length ? " (" + S.d.assigns.length + " people)." : "."))) return;
      S.busy = true;
      sb.from("visit_slots").upsert(pv.slots.map(function (s) { return { id: s.id, label: S.d.slots.filter(function (x) { return x.id === s.id; })[0].label, capacity: s.capacity }; })).then(function () {
        return sb.from("visit_assignments").delete().not("employee_id", "is", null);
      }).then(function (r) { if (r && r.error) throw r.error; return chunked(rows, function (part) { return sb.from("visit_assignments").insert(part); }); })
        .then(function () { S.preview.visit = null; return loadAll(); }).then(function () { msg("ok", "Assignment saved. Employees see it once you switch on 'Show Be-One time'."); }, fail);
    });
    on("#amsave", function () {
      var mn = parseInt(one("#ammin").value, 10), stp = parseInt(one("#amstep").value, 10);
      if (isNaN(mn) || mn < 2 || isNaN(stp) || stp < 1) return msg("err", "Start must be at least 2 and 'pair again every' at least 1.");
      sb.from("settings").update({ auto_match: { enabled: one("#amon").checked, min: mn, step: stp } }).eq("id", 1).then(function (r) { if (r.error) return fail(r.error); return loadAll().then(function () { msg("ok", "Settings saved."); }); }, fail);
    });
    on("#amrun", function () {
      msg("ok", "Matching is running…");
      sb.from("settings").update({ match_requested: true }).eq("id", 1).then(function (r) {
        if (r.error) throw r.error;
        return sb.rpc("admin_run_tick");
      }).then(function (r) { if (r && r.error) throw r.error; return loadAll(); }).then(function () { msg("ok", "Matching done."); }, function () { loadAll().then(function () { msg("ok", "Run requested: it starts within a minute. Press 'Refresh data' afterwards."); }); });
    });
    mountScanners();
    var gcsv = one("#gcsv"); if (gcsv) gcsv.onchange = function () { if (gcsv.files[0]) importGroups(gcsv.files[0]); };
    on("#gtpl", function () { download("groups-example.csv", toCsv([["email", "group"], ["sara.peeters@example.com", "Group 1"]])); });
    on("#gclear", function () {
      if (!window.confirm("Remove all groups? People stay in the app; only their group is cleared.")) return;
      sb.from("groups").delete().not("id", "is", null).then(function (r) { if (r.error) throw r.error; return loadAll(); }).then(function () { msg("ok", "All groups removed."); }, fail);
    });
  }
  function importCsv(file) {
    var fr = new FileReader();
    fr.onload = function () {
      var rows = parseCsv(String(fr.result)), head = rows.shift() || [], idx = {};
      head.forEach(function (h, i) { idx[h.trim().toLowerCase()] = i; });
      if (idx.name == null || idx.email == null) return msg("err", "The CSV needs the columns: name, email (first_name, role and linkedin are optional; first_name is what the app shows).");
      var seen = {}, bad = 0, list = [];
      rows.forEach(function (r) {
        var name = (r[idx.name] || "").trim(), email = (r[idx.email] || "").trim().toLowerCase();
        if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || seen[email]) { bad++; return; }
        seen[email] = 1;
        var li = idx.linkedin != null ? (r[idx.linkedin] || "").trim() : "";
        var row = { name: name, email: email, role: idx.role != null ? (r[idx.role] || "").trim() || null : null, linkedin: /^https:\/\//.test(li) ? li : null };
        if (idx.first_name != null) row.first_name = (r[idx.first_name] || "").trim() || null;
        if (idx.speakap != null) { var sk = (r[idx.speakap] || "").trim(); row.speakap_url = /^https:\/\//.test(sk) ? sk : null; }
        list.push(row);
      });
      var before = S.d.employees.length;
      chunked(list, function (part) { return sb.from("employees").upsert(part, { onConflict: "email", ignoreDuplicates: idx.first_name == null && idx.speakap == null }); })
        .then(loadAll).then(function () { msg("ok", "Imported " + (S.d.employees.length - before) + " new employees (" + (list.length - (S.d.employees.length - before)) + " already existed, " + bad + " rows skipped as invalid or duplicate)."); }, fail);
    };
    fr.readAsText(file);
  }

  /* ---------- helpers for groups and scans ---------- */
  function fmtTime(ts) { try { return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } }
  function scanMap() { var m = {}; (S.d.scans || []).forEach(function (x) { (m[x.employee_id] = m[x.employee_id] || {})[x.kind] = x.at; }); return m; }
  var STATUS = { waiting: ["Waiting", "dim"], inside: ["At Be-One", "now"], partly: ["Partly back", "now"], returned: ["Returned", "ok"], empty: ["No members", "dim"] };
  function groupInfo(g, sm) {
    sm = sm || scanMap();
    var ci = byId(S.d.checkins, "employee_id"), members = S.d.employees.filter(function (e) { return e.group_id === g.id; });
    var A = 0, R = 0, inside = 0, door = 0, firstIn = null, lastOut = null, slots = {};
    var asg = byId(S.d.assigns, "employee_id");
    members.forEach(function (e) {
      var x = sm[e.id] || {};
      if (ci[e.id]) door++;
      if (x["in"]) { A++; if (!firstIn || x["in"] < firstIn) firstIn = x["in"]; }
      if (x.out) { R++; if (!lastOut || x.out > lastOut) lastOut = x.out; }
      if (x["in"] && !x.out) inside++;
      if (asg[e.id]) slots[asg[e.id].slot_id] = (slots[asg[e.id].slot_id] || 0) + 1;
    });
    var M = members.length, slot = null, best = 0;
    Object.keys(slots).forEach(function (k) { if (slots[k] > best) { best = slots[k]; slot = +k; } });
    var status = M === 0 ? "empty" : R >= M ? "returned" : inside > 0 ? "inside" : (A === 0 && R === 0) ? "waiting" : "partly";
    return { members: members, M: M, A: A, R: R, inside: inside, door: door, firstIn: firstIn, lastOut: lastOut, slot: slot, status: status };
  }
  function pill(st) { return '<span class="pill ' + STATUS[st][1] + '">' + STATUS[st][0] + '</span>'; }

  function renderBoard() {
    var box = root.querySelector("#gboard"); if (!box || !S.d) return;
    var sm = scanMap(), gs = S.d.groups.slice().sort(function (a, b) { return a.name.localeCompare(b.name, undefined, { numeric: true }); });
    var infos = gs.map(function (g) { return { g: g, i: groupInfo(g, sm) }; });
    var cnt = { waiting: 0, inside: 0, returned: 0 };
    infos.forEach(function (x) { if (x.i.status === "waiting") cnt.waiting++; else if (x.i.status === "returned") cnt.returned++; else if (x.i.status !== "empty") cnt.inside++; });
    var slots = byId(S.d.slots);
    var out = '<div class="tiles" style="grid-template-columns:repeat(4,1fr);margin-bottom:14px"><div class="tile"><div class="n">' + gs.length + '</div><div class="l">Groups</div></div><div class="tile"><div class="n">' + cnt.waiting + '</div><div class="l">Waiting</div></div><div class="tile"><div class="n">' + cnt.inside + '</div><div class="l">At Be-One</div></div><div class="tile"><div class="n">' + cnt.returned + '</div><div class="l">Returned</div></div></div>';
    if (!gs.length) out += '<div class="empty"><b>No groups yet</b>Import a groups file above. The board appears here.</div>';
    else {
      out += '<div class="scroll"><table><thead><tr><th>Group</th><th>Slot</th><th>Members</th><th>Door</th><th>Arrived</th><th>Back</th><th>Status</th><th>First in</th><th>Last back</th><th></th></tr></thead><tbody>' +
        infos.map(function (x) {
          var i = x.i;
          return '<tr><td><button class="ghost sm" data-gsel="' + x.g.id + '">' + esc(x.g.name) + '</button></td><td>' + (i.slot ? esc(slots[i.slot] ? slots[i.slot].label : "Option " + i.slot) : "–") + '</td><td>' + i.M + '</td><td>' + i.door + '/' + i.M + '</td><td>' + i.A + '/' + i.M + '</td><td>' + i.R + '/' + i.M + '</td><td>' + pill(i.status) + '</td><td>' + (i.firstIn ? fmtTime(i.firstIn) : "–") + '</td><td>' + (i.lastOut ? fmtTime(i.lastOut) : "–") + '</td>' +
            '<td style="white-space:nowrap"><button class="ghost sm" data-gact="in" data-gid="' + x.g.id + '">All arrived</button> <button class="ghost sm" data-gact="out" data-gid="' + x.g.id + '">All back</button> <button class="ghost sm" data-gact="notify" data-gid="' + x.g.id + '">Notify</button> <button class="ghost sm" data-gact="reset" data-gid="' + x.g.id + '">Reset</button></td></tr>';
        }).join("") + '</tbody></table></div>';
      var sel = S.selGroup && gs.filter(function (g) { return g.id === S.selGroup; })[0];
      if (sel) {
        var gi = groupInfo(sel, sm), ci = byId(S.d.checkins, "employee_id");
        out += '<h3 class="sec" style="margin-top:18px">' + esc(sel.name) + '</h3><div class="scroll"><table><thead><tr><th>Name</th><th>Door</th><th>Arrived at Be-One</th><th>Back</th></tr></thead><tbody>' +
          gi.members.map(function (e) { var x = sm[e.id] || {}; return '<tr><td>' + esc(e.name) + '</td><td>' + (ci[e.id] ? fmtTime(ci[e.id].checked_in_at) : "–") + '</td><td>' + (x["in"] ? fmtTime(x["in"]) : "–") + '</td><td>' + (x.out ? fmtTime(x.out) : "–") + '</td></tr>'; }).join("") + '</tbody></table></div>';
      }
      out += '<p class="muted" style="margin-top:10px">"Returned" means every member has been scanned back. If someone is absent, use "All back" to close the group.</p>';
    }
    box.innerHTML = out;
    box.querySelectorAll("[data-gsel]").forEach(function (b) { b.onclick = function () { S.selGroup = +b.getAttribute("data-gsel"); renderBoard(); }; });
    box.querySelectorAll("[data-gact]").forEach(function (b) { b.onclick = function () { groupAction(+b.getAttribute("data-gid"), b.getAttribute("data-gact")); }; });
  }
  function reloadScans() { return selectAll("visit_scans").then(function (r) { S.d.scans = r; }); }
  function groupAction(gid, act) {
    var g = byId(S.d.groups)[gid], members = S.d.employees.filter(function (e) { return e.group_id === gid; }), sm = scanMap();
    if (act === "notify") return sendPush({ type: "group", id: gid }, "Be-One", "Het is tijd om naar Be-One te gaan.", g.name);
    if (act === "reset") {
      if (!window.confirm("Remove all Be-One scans of " + g.name + "?")) return;
      var ids = members.map(function (e) { return e.id; }), parts = []; for (var i = 0; i < ids.length; i += 100) parts.push(ids.slice(i, i + 100));
      return parts.reduce(function (p, part) { return p.then(function () { return sb.from("visit_scans").delete().in("employee_id", part).then(function (r) { if (r.error) throw r.error; }); }); }, Promise.resolve())
        .then(reloadScans).then(function () { renderBoard(); refreshScanners(); }, fail);
    }
    var rows = members.filter(function (e) { return !(sm[e.id] || {})[act]; }).map(function (e) { return { employee_id: e.id, kind: act }; });
    if (!rows.length) return msg("ok", g.name + ": everybody is already marked.");
    if (!window.confirm("Mark " + rows.length + " people of " + g.name + (act === "in" ? " as arrived at Be-One?" : " as back from Be-One?"))) return;
    chunked(rows, function (part) { return sb.from("visit_scans").upsert(part, { onConflict: "employee_id,kind", ignoreDuplicates: true }); })
      .then(reloadScans).then(function () { renderBoard(); refreshScanners(); }, fail);
  }
  function importGroups(file) {
    var fr = new FileReader();
    fr.onload = function () {
      var rows = parseCsv(String(fr.result)), head = rows.shift() || [], idx = {};
      head.forEach(function (h, i) { idx[h.trim().toLowerCase()] = i; });
      if (idx.email == null || idx.group == null) return msg("err", "The CSV needs the columns: email, group.");
      var byEmail = {}; S.d.employees.forEach(function (e) { byEmail[(e.email || "").toLowerCase()] = e; });
      var want = [], names = {}, unknown = 0;
      rows.forEach(function (r) {
        var e = byEmail[(r[idx.email] || "").trim().toLowerCase()], g = (r[idx.group] || "").trim();
        if (!e) { unknown++; return; }
        want.push({ e: e, g: g }); if (g) names[g] = 1;
      });
      var nameList = Object.keys(names);
      (nameList.length ? sb.from("groups").upsert(nameList.map(function (n) { return { name: n }; }), { onConflict: "name", ignoreDuplicates: true }) : Promise.resolve({}))
        .then(function (r) { if (r && r.error) throw r.error; return selectAll("groups"); })
        .then(function (gs) {
          var gid = {}; gs.forEach(function (g) { gid[g.name] = g.id; });
          var up = want.map(function (w) { return { id: w.e.id, name: w.e.name, email: w.e.email, group_id: w.g ? gid[w.g] : null }; });
          return chunked(up, function (part) { return sb.from("employees").upsert(part, { onConflict: "id" }); });
        }).then(loadAll).then(function () { msg("ok", "Groups updated for " + want.length + " people" + (unknown ? " (" + unknown + " rows with an unknown email skipped)." : ".")); }, fail);
    };
    fr.readAsText(file);
  }

  /* ---------- scanners: door check-in and Be-One arrival / return ---------- */
  function doorCounts() { return S.d.checkins.length + " / " + S.d.employees.length; }
  function beep(ok) { try { var C = window.AudioContext || window.webkitAudioContext, a = new C(), o = a.createOscillator(); o.frequency.value = ok ? 880 : 220; o.connect(a.destination); o.start(); setTimeout(function () { o.stop(); a.close(); }, ok ? 120 : 300); } catch (e) {} try { navigator.vibrate && navigator.vibrate(ok ? 80 : [120, 60, 120]); } catch (e) {} }
  function parseQr(text, expect) {
    var t = String(text || "").trim(), qm = t.match(/[?&]c=([A-Za-z0-9]+)/), i = t.indexOf("#"); if (qm) t = "c=" + qm[1]; else if (i >= 0) t = t.slice(i + 1);
    var kind = "door"; if (t.indexOf("b=") === 0) { kind = "beone"; t = t.slice(2); } else if (t.indexOf("c=") === 0) t = t.slice(2);
    if (!/^[A-Za-z0-9]{6,32}$/.test(t)) return null;
    if (kind !== expect) return { error: expect === "door" ? "That is the Be-One QR code. Use the Be-One scanner in the Be-One groups tab." : "That is the door ticket. Ask for the Be-One QR code (Be-One tab in the app)." };
    return { tok: t.toLowerCase() };
  }
  var scanners = {};
  function makeScanner(key, o) {
    var sc = { key: key, node: null, stream: null, timer: null, last: "", lastAt: 0, mode: o.modes ? o.modes[0].k : "" };
    function r(n) { return sc.node.querySelector('[data-r="' + n + '"]'); }
    sc.build = function () {
      sc.node = document.createElement("div"); sc.node.className = "card2";
      sc.node.innerHTML = '<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:12px"><div class="tile" style="padding:10px 18px"><div class="n" data-r="count" style="font-size:24px"></div><div class="l">' + o.counterLabel + '</div></div>' +
        (o.modes ? '<span data-r="modes">' + o.modes.map(function (m) { return '<button class="sm" data-mode="' + m.k + '">' + m.label + '</button> '; }).join("") + '</span>' : '') +
        '<button class="sm" data-r="start">Start camera</button><button class="ghost sm" data-r="stop" hidden>Stop camera</button></div>' +
        '<div data-r="warn"></div><div data-r="cam" hidden style="max-width:420px;border-radius:14px;overflow:hidden;border:1px solid var(--line);margin-bottom:12px"><video data-r="video" playsinline muted style="width:100%;display:block"></video></div>' +
        '<canvas data-r="canvas" hidden></canvas><div data-r="res" class="msg" hidden style="font-size:16px"></div>' +
        '<input type="text" data-r="search" placeholder="No QR? Search a name or email" style="max-width:320px;margin-top:6px"><div data-r="list"></div>';
      r("start").onclick = sc.start; r("stop").onclick = sc.stop; r("search").oninput = sc.search;
      sc.node.querySelectorAll("[data-mode]").forEach(function (b) { b.onclick = function () { sc.mode = b.getAttribute("data-mode"); sc.last = ""; sc.refresh(); sc.search(); }; });
    };
    sc.refresh = function () {
      if (!sc.node) return;
      r("count").textContent = o.count();
      r("warn").innerHTML = o.warn();
      sc.node.querySelectorAll("[data-mode]").forEach(function (b) { b.className = "sm" + (b.getAttribute("data-mode") === sc.mode ? "" : " ghost"); });
    };
    sc.mount = function () {
      var box = root.querySelector("#" + key + "box"); if (!box) return;
      if (!sc.node) sc.build();
      box.appendChild(sc.node);
      if (sc.stream) { try { r("video").play(); } catch (e) {} }
      sc.refresh();
    };
    sc.show = function (kind, text, undo) {
      var el = r("res"); el.hidden = false; el.className = "msg " + (kind === "ok" ? "ok" : "err");
      el.style.borderColor = kind === "warn" ? "#ff9a3c" : ""; el.style.color = kind === "warn" ? "#ff9a3c" : "";
      el.innerHTML = esc(text) + (undo ? ' <button class="ghost sm" data-r="undo" style="margin-left:10px">Undo</button>' : "");
      if (undo) el.querySelector("[data-r=undo]").onclick = undo;
    };
    sc.handle = function (text) {
      var p = parseQr(text, o.expect); if (!p) return;
      var now = Date.now(), tag = p.tok || p.error;
      if (tag === sc.last && now - sc.lastAt < 4000) return;
      sc.last = tag; sc.lastAt = now;
      if (p.error) { sc.show("err", p.error); beep(false); return; }
      var e = S.d.employees.filter(function (x) { return String(x.token).toLowerCase() === p.tok; })[0];
      if (!e) { sc.show("err", "Unknown code. Not on the guest list."); beep(false); return; }
      o.act(e, sc);
    };
    sc.start = function () {
      if (o.blocked()) return;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return sc.show("err", "Camera not available here (HTTPS and a camera are required). Use the search box below.");
      navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false }).then(function (st) {
        sc.stream = st; var v = r("video"); v.srcObject = st; v.play();
        r("cam").hidden = false; r("start").hidden = true; r("stop").hidden = false;
        var cv = r("canvas"), ctx = cv.getContext("2d", { willReadFrequently: true });
        sc.timer = setInterval(function () {
          if (!v.videoWidth || !window.jsQR) return;
          var k = Math.min(1, 640 / v.videoWidth); cv.width = Math.round(v.videoWidth * k); cv.height = Math.round(v.videoHeight * k);
          ctx.drawImage(v, 0, 0, cv.width, cv.height);
          var img = ctx.getImageData(0, 0, cv.width, cv.height), res = window.jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
          if (res && res.data) sc.handle(res.data);
        }, 200);
      }).catch(function () { sc.show("err", "Camera blocked. Allow camera access in the browser, or use the search box."); });
    };
    sc.stop = function () {
      clearInterval(sc.timer); sc.timer = null;
      if (sc.stream) sc.stream.getTracks().forEach(function (t) { t.stop(); }); sc.stream = null;
      if (!sc.node) return;
      r("cam").hidden = true; r("start").hidden = false; r("stop").hidden = true;
    };
    sc.search = function () {
      var q = r("search").value.trim().toLowerCase(), list = r("list");
      if (q.length < 2) { list.innerHTML = ""; return; }
      var hits = S.d.employees.filter(function (e) { return (e.name + " " + (e.email || "")).toLowerCase().indexOf(q) >= 0; }).slice(0, 6);
      list.innerHTML = hits.map(function (e) { return '<div class="switch"><span style="flex:1">' + esc(e.name) + '<small>' + esc(e.email || "") + '</small></span>' + o.manual(e, sc) + '</div>'; }).join("") || '<p class="muted">No match.</p>';
      list.querySelectorAll("[data-ci]").forEach(function (b) { b.onclick = function () { var e = S.d.employees.filter(function (x) { return x.id === b.getAttribute("data-ci"); })[0]; Promise.resolve(o.act(e, sc)).then(sc.search); }; });
    };
    return sc;
  }

  scanners.door = makeScanner("door", {
    expect: "door", counterLabel: "Checked in",
    count: doorCounts, warn: function () { return S.noCheckins ? '<div class="msg err">The check-in table is missing. Run supabase/migration-checkin.sql in the Supabase SQL editor, then refresh.</div>' : ""; },
    blocked: function () { return S.noCheckins; },
    manual: function (e) { var c = byId(S.d.checkins, "employee_id")[e.id]; return c ? '<span class="muted">in at ' + fmtTime(c.checked_in_at) + '</span>' : '<button class="sm" data-ci="' + esc(e.id) + '">Check in</button>'; },
    act: function (e, sc) {
      var done = byId(S.d.checkins, "employee_id")[e.id];
      if (done) { sc.show("warn", e.name + " was already checked in at " + fmtTime(done.checked_in_at)); beep(false); return Promise.resolve(); }
      return sb.from("checkins").upsert({ employee_id: e.id }, { onConflict: "employee_id", ignoreDuplicates: true }).then(function (r) {
        if (r.error) throw r.error;
        S.d.checkins.push({ employee_id: e.id, checked_in_at: new Date().toISOString() }); sc.refresh(); renderRecent();
        sc.show("ok", "Welcome, " + e.name + (e.role ? " (" + e.role + ")" : ""), function () {
          sb.from("checkins").delete().eq("employee_id", e.id).then(function (x) {
            if (x.error) return sc.show("err", x.error.message);
            S.d.checkins = S.d.checkins.filter(function (c) { return c.employee_id !== e.id; }); sc.refresh(); renderRecent(); sc.last = ""; sc.show("warn", "Check-in undone.");
          });
        }); beep(true);
      }).catch(function (err) { sc.show("err", "Could not save: " + ((err && err.message) || "error")); beep(false); });
    }
  });

  function mountScanners() { scanners.door.mount(); renderBoard(); renderRecent(); }
  function refreshScanners() { scanners.door.refresh(); }
  function stopAll() { scanners.door.stop(); }

  /* ---------- boot ---------- */
  function boot() {
    if (!sb) { S.loading = false; root.innerHTML = '<div class="login"><p class="muted">Set SUPABASE_URL and SUPABASE_ANON_KEY in js/config.js first (and set DEMO to false).</p></div>'; return; }
    var hs = location.hash || "";
    if (/type=recovery/.test(hs)) S.recovery = true;
    var he = (hs.match(/error_description=([^&]+)/) || [])[1];
    sb.auth.getSession().then(function (r) {
      S.user = r.data && r.data.session ? r.data.session.user : null;
      if (!S.user && (he || S.recovery)) { S.recovery = false; S.loginOk = false; S.loginMsg = "That link has expired or was already used. Press \u201cForgot password?\u201d below to get a new one."; }
      if (!S.user) { S.loading = false; return render(); }
      if (S.recovery) { S.loading = false; return render(); }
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
  setInterval(function () {
    if (!S.ok || !S.d || document.hidden) return;
    if (S.tab === "beone") reloadScans().then(function () { renderBoard(); }, function () {});
    else if (S.tab === "door") selectAll("checkins").then(function (r) { S.d.checkins = r; scanners.door.refresh(); renderRecent(); }, function () {});
  }, 15000);
  window.__adminBoot = boot; window.__adminScan = scanners;
  boot();
})();
