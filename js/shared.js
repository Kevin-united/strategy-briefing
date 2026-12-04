/* Shared logic for the employee app and the admin page:
   the questions, the PowerMatch score + pairing, and the Be-One visit slot assignment. */
(function (root) {
  "use strict";

  function L(en, nl) { return { en: en, nl: nl }; }
  function O(k, en, nl) { return { k: k, en: en, nl: nl }; }

  /* One step per corner of the night. Answers are stored as stable keys (not text),
     so they can be translated and matched across languages. */
  var STEPS = [
    { id: "fleet", icon: "car", title: L("Fleet", "Fleet"), key: "fleet",
      q: L("What excites you most about the fleet of the future?", "Wat boeit jou het meest aan de vloot van de toekomst?"),
      opts: [O("electric", "Electric driving", "Elektrisch rijden"), O("shared", "Shared mobility", "Gedeelde mobiliteit"),
             O("charging", "Charging infrastructure", "Laadinfrastructuur"), O("leasing", "Fleet cost & leasing", "Vlootkosten & leasing"),
             O("greener", "Greener fleets", "Groenere vloten"), O("routing", "Smart routing & data", "Slimme routes & data")],
      sl: { k: "plan", q: L("On the road, you are someone who…", "Onderweg ben jij iemand die…"),
            a: L("Plans every route", "Elke route plant"), b: L("Wings it", "Improviseert"), same: L("Similar planning style", "Gelijkaardige planningsstijl") } },
    { id: "media", icon: "play", title: L("Media", "Media"), key: "media",
      q: L("How do you like to take in and share ideas?", "Hoe neem je graag ideeën op en deel je ze?"),
      opts: [O("podcasts", "Podcasts", "Podcasts"), O("newsletters", "Newsletters", "Nieuwsbrieven"), O("linkedin", "LinkedIn", "LinkedIn"),
             O("video", "Video", "Video"), O("events", "Live events", "Live events"), O("books", "Books & articles", "Boeken & artikels")],
      sl: { k: "spot", q: L("When it comes to telling a story, you prefer…", "Als het over verhalen vertellen gaat, verkies je…"),
            a: L("Behind the scenes", "Achter de schermen"), b: L("In the spotlight", "In de schijnwerpers"), same: L("Similar spotlight comfort", "Even comfortabel in de schijnwerpers") } },
    { id: "matchpoint", icon: "match", title: L("Matchpoint", "Matchpoint"), key: "goals",
      q: L("What do you hope a new connection brings you?", "Wat hoop je dat een nieuwe connectie je brengt?"),
      opts: [O("mentee", "Find a mentor", "Een mentor vinden"), O("mentor", "Be a mentor", "Mentor zijn"),
             O("collab", "Start a collaboration", "Een samenwerking starten"), O("learn", "Learn something new", "Iets nieuws leren"),
             O("expertise", "Share my expertise", "Mijn expertise delen"), O("newrole", "Explore a new role", "Een nieuwe rol verkennen"),
             O("people", "Just meet people", "Gewoon mensen leren kennen")],
      sl: { k: "meet", q: L("You connect best in…", "Je legt het best contact in…"),
            a: L("One-to-one chats", "Gesprekken één op één"), b: L("Group conversations", "Groepsgesprekken"), same: L("Same way of meeting", "Dezelfde manier van ontmoeten") } },
    { id: "wellbeing", icon: "heart", title: L("Wellbeing", "Wellbeing"), key: "recharge",
      q: L("How do you recharge?", "Hoe laad jij op?"),
      opts: [O("sport", "Sport", "Sport"), O("nature", "Nature walks", "Wandelen in de natuur"), O("reading", "Reading", "Lezen"),
             O("family", "Family time", "Tijd met familie"), O("music", "Music", "Muziek"), O("mindful", "Mindfulness", "Mindfulness"),
             O("cooking", "Cooking", "Koken"), O("travel", "Travel", "Reizen")],
      sl: { k: "rhythm", q: L("Your natural rhythm is…", "Jouw natuurlijke ritme is…"),
            a: L("Early bird", "Vroege vogel"), b: L("Night owl", "Nachtuil"), same: L("Same daily rhythm", "Hetzelfde dagritme") } },
    { id: "kubx", icon: "coin", title: L("Kubx", "Kubx"), key: "motivators",
      q: L("What motivates you most at work?", "Wat motiveert jou het meest op het werk?"),
      opts: [O("recognition", "Recognition", "Erkenning"), O("growth", "Learning & growth", "Leren & groeien"), O("impact", "Impact", "Impact"),
             O("team", "Team moments", "Teammomenten"), O("autonomy", "Autonomy", "Autonomie"), O("reward", "Financial reward", "Financiële beloning")],
      sl: { k: "reward", q: L("What feels better to you?", "Wat voelt voor jou beter?"),
            a: L("Personal wins", "Persoonlijke successen"), b: L("Team wins", "Teamsuccessen"), same: L("Same view on rewards", "Dezelfde kijk op beloning") } }
  ];

  var LABELS = { mentor_fit: L("Mentor fit", "Mentor-match") };
  STEPS.forEach(function (s) { s.opts.forEach(function (o) { LABELS[o.k] = o; }); });

  function uniq(arr) { return arr.filter(function (x, i) { return arr.indexOf(x) === i; }); }

  /* Whitelist + clean whatever is stored, so bad data can never break the matching. */
  function sanitize(a) {
    var out = { sl: {} };
    a = a || {};
    STEPS.forEach(function (s) {
      var valid = s.opts.map(function (o) { return o.k; });
      var list = Array.isArray(a[s.key]) ? a[s.key] : [];
      out[s.key] = uniq(list.filter(function (k) { return valid.indexOf(k) >= 0; }));
      var v = a.sl && a.sl[s.sl.k];
      out.sl[s.sl.k] = (typeof v === "number" && isFinite(v)) ? Math.max(0, Math.min(100, v)) : 50;
    });
    return out;
  }

  function isComplete(a) {
    a = a || {};
    return STEPS.every(function (s) { return Array.isArray(a[s.key]) && a[s.key].length > 0; });
  }

  function inter(a, b) { return a.filter(function (x) { return b.indexOf(x) >= 0; }); }
  function jac(a, b) {
    if (!a.length && !b.length) return 0;
    var i = inter(a, b).length;
    return i / (a.length + b.length - i);
  }

  /* PowerMatch score between two (sanitized) answer sets. Higher = better fit. */
  function score(a, b) {
    var mentorFit = (a.goals.indexOf("mentee") >= 0 && b.goals.indexOf("mentor") >= 0) ||
                    (b.goals.indexOf("mentee") >= 0 && a.goals.indexOf("mentor") >= 0);
    var goalScore = Math.min(1, jac(a.goals, b.goals) + (mentorFit ? 0.6 : 0));
    var d = 0;
    STEPS.forEach(function (s) { d += Math.abs(a.sl[s.sl.k] - b.sl[s.sl.k]); });
    var sliderSim = 1 - (d / STEPS.length) / 100;
    var total = 0.20 * jac(a.fleet, b.fleet) + 0.15 * jac(a.media, b.media) + 0.25 * goalScore +
                0.15 * jac(a.recharge, b.recharge) + 0.15 * jac(a.motivators, b.motivators) + 0.10 * sliderSim;
    var shared = [].concat(inter(a.fleet, b.fleet), inter(a.goals, b.goals), inter(a.motivators, b.motivators),
                           inter(a.recharge, b.recharge), inter(a.media, b.media));
    if (mentorFit) shared.push("mentor_fit");
    return { score: total, shared: shared };
  }

  /* Pair everybody with exactly one PowerMatch (a trio if the number of people is odd).
     people: [{id, answers}] -> {rows:[{employee_id, partner_id, score, shared}], pairs, trios} */
  function pairUp(people) {
    var P = people.filter(function (p) { return isComplete(p.answers); })
      .map(function (p) { return { id: p.id, a: sanitize(p.answers) }; })
      .sort(function (x, y) { return x.id < y.id ? -1 : 1; });
    var n = P.length, cache = {};
    function s(i, j) {
      if (i > j) { var t = i; i = j; j = t; }
      var k = i * n + j;
      if (!(k in cache)) cache[k] = score(P[i].a, P[j].a);
      return cache[k];
    }
    var all = [];
    for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) all.push([i, j, s(i, j).score]);
    all.sort(function (x, y) { return y[2] - x[2] || x[0] - y[0] || x[1] - y[1]; });
    var used = {}, pairs = [];
    all.forEach(function (e) {
      if (!used[e[0]] && !used[e[1]]) { used[e[0]] = used[e[1]] = true; pairs.push([e[0], e[1]]); }
    });
    var left = []; for (var q = 0; q < n; q++) if (!used[q]) left.push(q);

    /* local improvement: swap partners between two pairs when that raises the total score */
    var improved = true, passes = 0;
    while (improved && passes++ < 30) {
      improved = false;
      for (var x = 0; x < pairs.length; x++) for (var y = x + 1; y < pairs.length; y++) {
        var a = pairs[x][0], b = pairs[x][1], c = pairs[y][0], d = pairs[y][1];
        var cur = s(a, b).score + s(c, d).score, alt1 = s(a, c).score + s(b, d).score, alt2 = s(a, d).score + s(b, c).score;
        if (alt1 > cur + 1e-9 && alt1 >= alt2) { pairs[x] = [a, c]; pairs[y] = [b, d]; improved = true; }
        else if (alt2 > cur + 1e-9) { pairs[x] = [a, d]; pairs[y] = [b, c]; improved = true; }
      }
    }

    var rows = [], trios = [];
    function addRow(i, j) { var r = s(i, j); rows.push({ employee_id: P[i].id, partner_id: P[j].id, score: Math.round(r.score * 1000) / 1000, shared: r.shared }); }
    pairs.forEach(function (p) { addRow(p[0], p[1]); addRow(p[1], p[0]); });
    left.forEach(function (x) {                      /* odd one out joins the best-fitting pair */
      var best = -1, bi = -1;
      pairs.forEach(function (p, idx) { var v = s(x, p[0]).score + s(x, p[1]).score; if (v > best) { best = v; bi = idx; } });
      if (bi >= 0) {
        var p = pairs[bi];
        addRow(x, p[0]); addRow(x, p[1]); addRow(p[0], x); addRow(p[1], x);
        trios.push([P[x].id, P[p[0]].id, P[p[1]].id]);
      }
    });
    return { rows: rows, pairs: pairs.map(function (p) { return [P[p[0]].id, P[p[1]].id]; }), trios: trios, matched: n, skipped: people.length - n };
  }

  /* Be-One visit: give everybody their highest-ranked slot that still has room.
     people: [{id, ranking:[slotIds]|null}], slots: [{id, capacity}], rnd: () => [0,1) */
  function assignVisits(people, slots, rnd) {
    rnd = rnd || Math.random;
    var cap = {}, count = {}, rankHit = { 1: 0, 2: 0, 3: 0, other: 0 };
    slots.forEach(function (s) { cap[s.id] = s.capacity; count[s.id] = 0; });
    var withPref = people.filter(function (p) { return p.ranking && p.ranking.length; });
    var without = people.filter(function (p) { return !(p.ranking && p.ranking.length); });
    for (var i = withPref.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = withPref[i]; withPref[i] = withPref[j]; withPref[j] = t; }
    var assign = {}, unassigned = [];
    withPref.forEach(function (p) {
      for (var r = 0; r < p.ranking.length; r++) {
        var sid = p.ranking[r];
        if (count[sid] != null && count[sid] < cap[sid]) { assign[p.id] = sid; count[sid]++; rankHit[r < 3 ? r + 1 : "other"]++; return; }
      }
      unassigned.push(p.id);
    });
    without.concat(unassigned.splice(0).map(function (id) { return { id: id }; })).forEach(function (p) {
      var best = null;
      slots.forEach(function (s) { var free = cap[s.id] - count[s.id]; if (free > 0 && (best === null || free > cap[best] - count[best])) best = s.id; });
      if (best === null) unassigned.push(p.id); else { assign[p.id] = best; count[best]++; rankHit.other++; }
    });
    return { assign: assign, unassigned: unassigned, count: count, rankHit: rankHit, noPreference: without.length };
  }

  function mulberry32(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  root.EP = { STEPS: STEPS, LABELS: LABELS, sanitize: sanitize, isComplete: isComplete, score: score, pairUp: pairUp, assignVisits: assignVisits, mulberry32: mulberry32 };
  if (typeof module !== "undefined" && module.exports) module.exports = root.EP;
})(typeof window !== "undefined" ? window : globalThis);
