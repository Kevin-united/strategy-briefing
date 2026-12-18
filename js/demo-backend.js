/* Demo mode: behaves like the database functions in schema.sql, but keeps everything in this browser.
   Used when APP_CONFIG.DEMO is true. */
(function (root) {
  var PEOPLE = [
    ["sara", "Sara Peeters", "Energy consultant"], ["tom", "Tom Janssens", "Solar engineer"], ["nora", "Nora Willems", "Data analyst"],
    ["bram", "Bram Vermeulen", "CTO"], ["lien", "Lien Maes", "Project manager"], ["jonas", "Jonas De Smet", "Business developer"],
    ["amira", "Amira El Idrissi", "Sustainability lead"], ["kobe", "Kobe Hendrickx", "Grid engineer"], ["marie", "Marie Lambert", "Energy trader"],
    ["daan", "Daan Goossens", "Architect"], ["pieter", "Pieter Claes", "Technical director"], ["elise", "Elise Dubois", "Project manager"]
  ];
  var KEY = "ep_demo_v1";

  function fresh() {
    var rnd = EP.mulberry32(11), st = { features: { match_form: true, visit_form: true, match_result: false, visit_result: false, show_info: false }, profiles: {}, prefs: {}, matches: null, assign: null };
    function pick(arr, k) { var a = arr.slice(), o = []; while (o.length < k && a.length) o.push(a.splice(Math.floor(rnd() * a.length), 1)[0]); return o; }
    PEOPLE.forEach(function (p, i) {
      if (p[0] === "sara" || p[0] === "elise") return;               // these two start empty so the form can be shown
      var a = {};
      EP.STEPS.forEach(function (s) { a[s.key] = pick(s.opts.map(function (o) { return o.k; }), 2 + Math.floor(rnd() * 2)); });
      st.profiles[p[0]] = a;
      var r = [1, 2, 3].sort(function () { return rnd() - 0.5; });
      st.prefs[p[0]] = r;
    });
    return st;
  }
  function load() { try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && s.features) return s; } catch (e) {} return fresh(); }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  var SLOTS = [{ id: 1, label: "19:45 – 20:15" }, { id: 2, label: "20:20 – 21:00" }, { id: 3, label: "21:05 – 22:50" }];
  function emp(t) { t = String(t || "").trim().toLowerCase(); return PEOPLE.filter(function (p) { return p[0] === t; })[0]; }

  function computeResults(st) {
    var people = Object.keys(st.profiles).map(function (k) { return { id: k, answers: st.profiles[k] }; });
    var r = EP.pairUp(people);
    st.matches = {};
    r.rows.forEach(function (x) { (st.matches[x.employee_id] = st.matches[x.employee_id] || []).push({ id: x.partner_id, shared: x.shared }); });
    var vp = PEOPLE.map(function (p) { return { id: p[0], ranking: st.prefs[p[0]] || null }; });
    st.assign = EP.assignVisits(vp, SLOTS.map(function (s) { return { id: s.id, capacity: 6 }; }), EP.mulberry32(5)).assign;
  }

  function rpc(name, a) {
    var st = load(), e = emp(a.p_token);
    function ok(d) { return Promise.resolve({ data: d === undefined ? null : d, error: null }); }
    function fail(m) { return Promise.resolve({ data: null, error: { message: m } }); }
    if (name === "app_state") {
      if (!e) return ok({ error: "invalid" });
      var k = e[0], res = { features: st.features, me: { name: e[1], role: e[2] }, profile: st.profiles[k] || null, ranking: st.prefs[k] || null, slots: SLOTS };
      if (st.features.match_result) {
        if (!st.matches) computeResults(st);
        res.matches = (st.matches[k] || []).map(function (m) { var p = emp(m.id); return { pid: p[0], can_message: true, email: String(p[1]).toLowerCase().replace(/[^a-z]+/g, ".") + "@example.com", first_name: String(p[1]).split(" ")[0], name: p[1], role: p[2], linkedin: "https://www.linkedin.com/in/voorbeeld-" + p[0], shared: m.shared }; });
      }
      if (st.features.visit_result) {
        if (!st.assign) computeResults(st);
        var s = SLOTS.filter(function (x) { return x.id === st.assign[k]; })[0];
        res.visit = s || null; res.group = "Group 2";
      }
      save(st); return ok(res);
    }
    if (!e) return fail("invalid");
    if (name === "save_profile") {
      if (!st.features.match_form) return fail("closed");
      if (st.features.visit_form && !st.prefs[e[0]]) return fail("visit_first");
      st.profiles[e[0]] = a.p_answers; st.matches = null; st.assign = null; save(st); return ok();
    }
    if (name === "save_visit_prefs") {
      if (!st.features.visit_form) return fail("closed");
      var r = a.p_ranking;
      if (!r || r.length !== 3 || r.slice().sort().join() !== "1,2,3") return fail("bad_input");
      st.prefs[e[0]] = r; st.assign = null; save(st); return ok();
    }
    return fail("unknown");
  }

  root.createDemoClient = function () { return { rpc: rpc }; };
  root.DEMO = {
    people: PEOPLE,
    setFeature: function (k, v) { var st = load(); st.features[k] = v; if (v) { st.matches = null; st.assign = null; } save(st); },
    features: function () { return load().features; },
    reset: function () { try { localStorage.removeItem(KEY); } catch (e) {} }
  };
})(window);
