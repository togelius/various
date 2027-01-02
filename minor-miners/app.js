(function () {
  "use strict";

  var Sim = window.MinorSim;
  var SAVE_KEY = "minor-miners-save-v2";
  var app = document.getElementById("app");
  var state = null;
  var plan = null;
  var plan0 = null;
  var screen = "title";
  var soundOn = false;
  var anim = null;

  function $(html) {
    var d = document.createElement("div");
    d.innerHTML = html.trim();
    return d.firstElementChild;
  }

  function save() {
    if (!state) return;
    localStorage.setItem(SAVE_KEY, JSON.stringify({ state: state, plan: plan, screen: screen, soundOn: soundOn }));
  }

  function load() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      var data = JSON.parse(raw);
      if (!data || !data.state) return false;
      state = data.state;
      plan = data.plan || Sim.defaultPlan(state);
      plan0 = Sim.clone(plan);
      screen = data.screen === "title" || data.screen === "shift" ? "play" : data.screen || "play";
      soundOn = !!data.soundOn;
      if (state.over) screen = "end";
      return true;
    } catch (err) {
      return false;
    }
  }

  function clearSave() {
    localStorage.removeItem(SAVE_KEY);
  }

  function bellSound() {
    if (!soundOn) return;
    var ctx = new (window.AudioContext || window.webkitAudioContext)();
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = 660;
    g.gain.value = 0.0001;
    o.connect(g); g.connect(ctx.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.7);
    o.stop(ctx.currentTime + 0.72);
  }

  function currentForecast() {
    return Sim.forecast(state, plan);
  }

  var undoStack = [];

  function setPlan(patch) {
    undoStack.push(Sim.clone(plan));
    Object.keys(patch).forEach(function (k) { plan[k] = patch[k]; });
    if (state.door === "selfClosing") {
      plan.rehang = false;
      plan.door = "selfClosing";
    }
    save();
    render();
  }

  function startNew() {
    state = Sim.newGame();
    plan = Sim.defaultPlan(state);
    plan0 = Sim.clone(plan);
    undoStack = [];
    screen = "play";
    save();
    render();
  }

  function undoPlan() {
    plan = undoStack.length ? undoStack.pop() : Sim.clone(plan0);
    save();
    render();
  }

  function ringBell() {
    var f = currentForecast();
    if (!f.canAfford || !f.timberOk) return;
    bellSound();
    screen = "shift";
    save();
    render();
    runShift(f);
  }

  function runShift(f) {
    var stage = document.getElementById("shift-mine");
    if (!stage) return;
    stage.innerHTML = mineSvg(state, plan, f, true);
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var speed = 1;
    var t0 = performance.now();
    var duration = reduce ? 400 : 5200;
    var skipped = false;
    var speedBtn = document.getElementById("speed-btn");
    var skipBtn = document.getElementById("skip-btn");
    if (speedBtn) speedBtn.onclick = function () {
      speed = speed === 1 ? 3 : 1;
      speedBtn.textContent = speed === 1 ? "Faster" : "Slower";
    };
    if (skipBtn) skipBtn.onclick = function () { skipped = true; };

    function frame(now) {
      if (screen !== "shift") return;
      var elapsed = (now - t0) * speed;
      var p = skipped ? 1 : Math.min(1, elapsed / duration);
      paintTubs(p, f);
      if (p < 1) anim = requestAnimationFrame(frame);
      else finishShift();
    }
    anim = requestAnimationFrame(frame);
  }

  function paintTubs(p, f) {
    var west = document.getElementById("tub-west");
    var east = document.getElementById("tub-east");
    var cage = document.getElementById("tub-cage");
    if (!west || !east || !cage) return;
    var wq = f.westQueue > 0;
    var westX = wq ? 210 + Math.min(p, 0.45) * 80 : 180 + p * 250;
    west.setAttribute("transform", "translate(" + westX + " 318)");
    east.setAttribute("transform", "translate(" + (700 - p * 250) + " 318)");
    var cageY = 300 - Math.sin(Math.min(1, p) * Math.PI) * 170;
    cage.setAttribute("transform", "translate(430 " + cageY + ")");
    var wheel = document.getElementById("engine-wheel");
    if (wheel) wheel.setAttribute("transform", "rotate(" + (p * 720) + " 0 0)");
  }

  function finishShift() {
    var result = Sim.commit(state, plan);
    if (!result.ok) {
      screen = "play";
      render();
      return;
    }
    state = result.state;
    screen = state.over && state.ending === "replaced" ? "end" : "accounts";
    save();
    render();
  }

  function chooseRemit(amount) {
    state = Sim.remit(state, amount);
    plan = Sim.defaultPlan(state);
    plan0 = Sim.clone(plan);
    undoStack = [];
    screen = state.over ? "end" : "play";
    save();
    render();
  }

  function mineSvg(st, pl, f, moving) {
    var door = f.door;
    var eastBad = f.eastAir < 50;
    var westQueue = f.westQueue;
    var doorOpen = door === "wedged" || door === "unattended";
    var nellAtDoor = pl.nell === "door" && door !== "selfClosing";
    return (
      '<svg viewBox="0 0 900 520" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Cross-section of Little Hope Colliery">' +
        '<defs>' +
          '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8ea0a8"/><stop offset="1" stop-color="#d7c7a4"/></linearGradient>' +
          '<linearGradient id="earth" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b5340"/><stop offset="1" stop-color="#2c241c"/></linearGradient>' +
        '</defs>' +
        '<rect width="900" height="210" fill="url(#sky)"/>' +
        '<rect y="210" width="900" height="310" fill="url(#earth)"/>' +
        '<path d="M0 210 C 140 170, 260 230, 400 200 S 700 160, 900 210 L 900 250 L 0 250 Z" fill="#4e6a45"/>' +
        cottage(70, 168) + cottage(130, 176) + cottage(190, 170) +
        '<rect x="300" y="148" width="90" height="52" fill="#5c4636"/>' +
        '<text x="345" y="178" text-anchor="middle" fill="#f3ead7" font-size="14">SCREENS</text>' +
        '<rect x="470" y="132" width="70" height="68" fill="#3f342c"/>' +
        '<g transform="translate(505 150)"><g id="engine-wheel"><circle r="16" fill="none" stroke="#e0a24a" stroke-width="3"/><path d="M0-16 V16 M-16 0 H16" stroke="#e0a24a" stroke-width="2"/></g></g>' +
        '<text x="505" y="214" text-anchor="middle" fill="#f3ead7" font-size="11">ENGINE</text>' +
        '<rect x="620" y="168" width="120" height="18" fill="#3a332c"/>' +
        '<text x="680" y="181" text-anchor="middle" fill="#f3ead7" font-size="11">SIDING</text>' +
        '<rect x="418" y="210" width="24" height="250" fill="#1a1512"/>' +
        '<text x="430" y="470" text-anchor="middle" fill="#cbb892" font-size="11">SHAFT</text>' +
        road(150, 318, 270) + road(470, 318, 250) +
        '<text x="200" y="300" fill="#f3ead7" font-size="12">WEST ROAD</text>' +
        '<text x="560" y="300" fill="#f3ead7" font-size="12">EAST ROAD</text>' +
        face(78, 300, "WEST FACE", f.westAir) +
        face(760, 300, "EAST FACE", f.eastAir) +
        doorMark(400, 318, door) +
        pumpMark(st.pump) +
        airArrows(door, eastBad) +
        person(nellAtDoor ? 372 : pl.nell === "screens" ? 300 : 250, nellAtDoor ? 368 : pl.nell === "screens" ? 128 : 368, "Nell") +
        person(70, 368, "Tom") +
        person(820, 368, "Jack") +
        person(760, 368, "Will") +
        person(318, 128, "Martha") +
        (westQueue ? '<text x="250" y="360" fill="#e0a24a" font-size="13">Waiting: ' + westQueue + " tubs</text>" : "") +
        (f.screenQueue ? '<text x="300" y="128" fill="#e0a24a" font-size="12">Unsorted: ' + f.screenQueue + "</text>" : "") +
        (moving ? '<g id="tub-west" class="tub" transform="translate(180 318)">' + tub() + "</g>" +
          '<g id="tub-east" class="tub" transform="translate(700 318)">' + tub() + "</g>" +
          '<g id="tub-cage" class="tub" transform="translate(430 300)">' + tub() + "</g>" : "") +
        '<text x="20" y="32" fill="#1c1612" font-size="22" font-family="Libre Baskerville, serif">Little Hope Colliery</text>' +
        '<text x="20" y="56" fill="#1c1612" font-size="16">' + Sim.QUARTERS[Math.min(st.quarter, 3)].season + " " + Sim.QUARTERS[Math.min(st.quarter, 3)].year + "</text>" +
      "</svg>"
    );
  }

  function cottage(x, y) {
    return '<g transform="translate(' + x + " " + y + ')"><rect width="42" height="28" fill="#d9c7a4"/><polygon points="0,0 21,-14 42,0" fill="#6a4034"/></g>';
  }
  function road(x, y, w) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="10" fill="#2a241f"/><path d="M' + x + " " + (y + 10) + " H" + (x + w) + '" stroke="#8a6230" stroke-width="2"/>';
  }
  function face(x, y, label, air) {
    var col = air < 50 ? "#8c3a32" : "#3d5c45";
    return '<g><rect x="' + x + '" y="' + y + '" width="70" height="46" fill="#1c1612" stroke="' + col + '" stroke-width="3"/>' +
      '<text x="' + (x + 35) + '" y="' + (y + 20) + '" text-anchor="middle" fill="#f3ead7" font-size="14">' + label + "</text>" +
      '<text x="' + (x + 35) + '" y="' + (y + 38) + '" text-anchor="middle" fill="' + col + '" font-size="14">air ' + air + "</text></g>";
  }
  function doorMark(x, y, door) {
    var label = door === "wedged" ? "WEDGED" : door === "unattended" ? "OPEN" : door === "selfClosing" ? "SELF-SHUT" : "SHUT";
    var fill = door === "wedged" || door === "unattended" ? "#8c3a32" : "#e0a24a";
    return '<g><rect x="' + x + '" y="' + (y - 28) + '" width="10" height="38" fill="' + fill + '"/>' +
      '<text x="' + (x + 5) + '" y="' + (y - 36) + '" text-anchor="middle" fill="#f3ead7" font-size="13">' + label + "</text></g>";
  }
  function pumpMark(pump) {
    var col = pump < 40 ? "#8c3a32" : "#7ea0a8";
    return '<g><rect x="500" y="430" width="54" height="28" fill="#1c1612" stroke="' + col + '"/>' +
      '<text x="527" y="449" text-anchor="middle" fill="' + col + '" font-size="13">PUMP ' + pump + "</text>" +
      '<ellipse cx="430" cy="455" rx="70" ry="10" fill="#35525a" opacity="' + (pump < 45 ? 0.7 : 0.25) + '"/></g>';
  }
  function airArrows(door, eastBad) {
    var east = eastBad ? "#8c3a32" : "#7ea0a8";
    var westEnd = door === "unattended" ? "#c4a46a" : "#7ea0a8";
    return '<g class="airflow" fill="none" stroke-width="2">' +
      '<path d="M430 250 C 360 270, 280 280, 180 300" stroke="' + westEnd + '" marker-end="url(#none)"/>' +
      '<path d="M430 250 C 520 270, 620 280, 740 300" stroke="' + east + '"/>' +
      '<text x="250" y="268" fill="' + westEnd + '" font-size="11">air</text>' +
      '<text x="620" y="268" fill="' + east + '" font-size="11">air</text></g>';
  }
  function person(x, y, name) {
    return '<g transform="translate(' + x + " " + y + ')"><circle cy="-10" r="5" fill="#f3ead7"/><rect x="-4" y="-5" width="8" height="12" fill="#f3ead7"/>' +
      '<text y="24" text-anchor="middle" fill="#f3ead7" font-size="16">' + name + "</text></g>";
  }
  function tub() {
    return '<rect x="-10" y="-8" width="20" height="10" fill="#1c1612" stroke="#e0a24a"/><circle cx="-6" cy="4" r="2.5" fill="#cbb892"/><circle cx="6" cy="4" r="2.5" fill="#cbb892"/>';
  }

  function renderTitle() {
    var has = !!localStorage.getItem(SAVE_KEY);
    app.innerHTML = "";
    app.appendChild($('<main class="title-screen"><section class="sheet">' +
      '<p class="kicker">Little Hope Colliery, 1842</p>' +
      "<h1>Minor Miners</h1>" +
      '<p class="subtitle">They yearn for the mine.</p>' +
      "<p>You run a small coal pit for four quarters. Each quarter the mill asks for coal. You decide who works where, then ring the bell and see what the pit actually sold.</p>" +
      "<ol class=\"howto\">" +
        "<li>Read the mill order. Coal only counts once it has been hauled up and sorted on the screens.</li>" +
        "<li>Put Nell on the door, the screens, or haulage. The door matters: if nobody opens it, west coal waits underground.</li>" +
        "<li>Check the forecast. It says how many tubs you will sell, and who will be working in bad air. You can undo anything until you ring the bell.</li>" +
      "</ol>" +
      '<div class="row">' +
        '<button class="btn" id="new-game">Begin the spring</button>' +
        (has ? '<button class="btn secondary" id="continue-game">Resume the books</button>' : "") +
        '<button class="btn ghost" id="sound-toggle">' + (soundOn ? "Bell: on" : "Bell: off") + "</button>" +
      "</div>" +
      '<p class="note" style="margin-top:16px">A tub is one load of coal. The owners want £100 sent to them by the end of the year.</p>' +
    "</section></main>"));
    document.getElementById("new-game").onclick = startNew;
    var cont = document.getElementById("continue-game");
    if (cont) cont.onclick = function () { if (load()) render(); };
    document.getElementById("sound-toggle").onclick = function () { soundOn = !soundOn; renderTitle(); };
  }

  function renderPlay() {
    var q = Sim.QUARTERS[state.quarter];
    var f = currentForecast();
    var doorLocked = state.door === "selfClosing";
    app.innerHTML = "";
    var root = $('<div class="play"></div>');
    root.appendChild($('<header class="mast"><div><strong>Minor Miners</strong><div>' + q.season + " " + q.year + "</div></div>" +
      '<div class="stats">' +
        stat("Cash in hand", "£" + state.cash) +
        stat("Sent to owners", "£" + state.remitted + " of £" + Sim.OWNERS_REQUEST) +
        stat("Oil and timber", state.oil + " and " + state.timber) +
        stat("Shaw trust", String(state.trust)) +
      "</div></header>"));
    root.appendChild($('<section class="mine-pane">' + mineSvg(state, plan, f, false) + "</section>"));
    root.appendChild($('<div class="brief ' + (f.saleable >= f.order ? "ok" : "short") + '">' +
      "<strong>" + situationLine(f) + "</strong>" +
      "<span>" + coachLine(state, plan, f) + "</span>" +
      chainHtml(f) +
    "</div>"));
    var board = $('<div class="board"></div>');
    board.innerHTML =
      '<section class="post"><p class="kicker">Letters received this morning</p>' + q.post.map(function (p) { return "<p>" + p + "</p>"; }).join("") + "</section>" +
      '<section class="block"><p class="label">Where Nell works</p><div class="choices" id="nell-choices"></div>' +
        '<p class="hint" id="nell-hint"></p>' +
        '<p class="label" style="margin-top:10px">West door</p><div class="choices" id="door-choices"></div>' +
        '<p class="hint">Shut between tubs, the door keeps air on the east road. Wedged open, west tubs move even if Nell is elsewhere, and the east air goes bad.</p>' +
        '<p class="label" style="margin-top:10px">Shift length</p><div class="choices" id="shift-choices"></div>' +
        '<p class="hint">Eleven hours dig more coal. The air gets worse, and someone is more likely to be hurt.</p>' +
        '<p class="label" style="margin-top:10px">Supplies and repairs</p>' +
        stepper("Buy lamp oil, £" + q.oilPrice + " each. You have " + state.oil + ".", "oil") +
        stepper("Buy timber, £" + q.timberPrice + " each. You have " + state.timber + ".", "timber") +
        '<div class="choices" id="pump-choices" style="margin-top:8px"></div>' +
        '<p class="hint">The pump is at ' + state.pump + ". Below 40, the lower roads may flood.</p>" +
        '<div class="choices" id="extra-choices" style="margin-top:8px"></div>' +
      "</section>" +
      '<section class="forecast"><p class="kicker">If you ring the bell now</p>' +
        "<p class=\"forecast-lead\">" + forecastLead(f) + "</p>" +
        '<div class="forecast-grid">' +
          fg("Coal dug", (f.westOut + f.eastOut) + " tubs") +
          fg("Coal hauled up", f.brought + " tubs") +
          fg("Coal sorted", f.saleable + " tubs") +
          fg("Mill order", f.orderFill + " of " + f.order) +
          fg("West air", airWord(f.westAir), f.westAir < 50) +
          fg("East air", airWord(f.eastAir), f.eastAir < 50) +
          fg("Money in", "£" + f.revenue) +
          fg("Money out", "£" + f.costs) +
          fg("Cash after", "£" + f.cashAfter, f.cashAfter < 0) +
          fg("Pump after", String(Math.max(8, f.pumpAfter)), f.pumpAfter < 40) +
        "</div>" +
        (f.namesInBadAir.length ? '<p class="bad">Bad air this quarter: ' + f.namesInBadAir.join(", ") + ".</p>" : "<p>Both roads have usable air.</p>") +
        '<p class="' + (f.injuryRisk >= 0.16 || f.floodRisk >= 0.18 ? "bad" : "hint") + '">This forecast assumes the pump holds and nobody is hurt. Injury risk is ' + Math.round(f.injuryRisk * 100) + "%. Flood risk is " + Math.round(f.floodRisk * 100) + "%.</p>" +
        '<ul class="why">' + f.why.map(function (w) { return "<li>" + plainWhy(w) + "</li>"; }).join("") + "</ul>" +
        (!f.canAfford || !f.timberOk ? '<p class="bad">' + (!f.timberOk ? "Not enough timber for that work." : "Cash and credit will not cover those costs.") + "</p>" : "") +
      "</section>";
    root.appendChild(board);
    root.appendChild($('<div class="bellbar">' +
        '<button class="btn secondary" id="undo-btn">Undo</button>' +
        '<button class="btn" id="bell-btn"' + ((!f.canAfford || !f.timberOk) ? " disabled" : "") + ">Ring the bell</button>" +
      "</div>"));
    app.appendChild(root);

    fillChoices("nell-choices", [
      ["door", "Open the door"],
      ["screens", "Sort coal"],
      ["haulage", "Help haul"]
    ], plan.nell, function (v) { setPlan({ nell: v }); });
    document.getElementById("nell-hint").textContent = nellHint(plan.nell);

    var doorOpts = doorLocked
      ? [["selfClosing", "Shuts itself"]]
      : [["staffed", "Shut between tubs"], ["wedged", "Leave wedged open"]];
    fillChoices("door-choices", doorOpts, doorLocked ? "selfClosing" : plan.door, function (v) { setPlan({ door: v, rehang: false }); });

    fillChoices("shift-choices", [["9", "Nine hours"], ["11", "Eleven hours"]], String(plan.shift), function (v) { setPlan({ shift: Number(v) }); });
    fillChoices("pump-choices", [["none", "Leave pump"], ["patch", "Patch £3"], ["overhaul", "Overhaul £12"]], plan.pump, function (v) { setPlan({ pump: v }); });

    var extras = document.getElementById("extra-choices");
    extras.appendChild(choiceBtn("Pay danger money, £6", plan.dangerMoney, function () { setPlan({ dangerMoney: !plan.dangerMoney }); }));
    if (!doorLocked) extras.appendChild(choiceBtn("Fit a door that shuts itself, £8", plan.rehang, function () { setPlan({ rehang: !plan.rehang, door: "staffed" }); }));

    bindStepper("oil", plan.buyOil, function (n) { setPlan({ buyOil: n }); });
    bindStepper("timber", plan.buyTimber, function (n) { setPlan({ buyTimber: n }); });
    document.getElementById("undo-btn").onclick = undoPlan;
    document.getElementById("bell-btn").onclick = ringBell;
  }

  function airWord(n) {
    if (n < 40) return n + ", poor";
    if (n < 50) return n + ", thin";
    return n + ", usable";
  }

  function situationLine(f) {
    if (f.saleable >= f.order) return "This plan fills the mill order: " + f.saleable + " tubs sorted, " + f.order + " wanted.";
    return "This plan misses the mill order: " + f.saleable + " tubs sorted, " + f.order + " wanted.";
  }

  function coachLine(st, pl, f) {
    if (st.quarter === 0 && pl.nell === "door" && !pl.rehang && pl.door !== "wedged") {
      return "Nell is opening the door, so the west coal moves. The screens can sort only 12 tubs. Try putting her on sorting.";
    }
    if (f.door === "unattended") {
      return "Nobody is opening the west door, so " + f.westQueue + " tubs wait below. Leave the door wedged open, or fit one that shuts itself.";
    }
    if (f.door === "wedged") {
      return "The west queue is gone. East air is poor, and Jack Pugh and Will Pugh are named in the forecast.";
    }
    if (pl.rehang || st.door === "selfClosing") {
      return "The door shuts itself. Nell can sort coal, and the east road keeps its air. The fitting costs money and a little west output.";
    }
    if (f.screenQueue > 0) return "More coal is coming up than the screens can sort. Sorted coal is what the mill buys.";
    return "Change a choice and the forecast updates. Nothing is final until you ring the bell.";
  }

  function nellHint(where) {
    if (where === "door") return "Nell sits by the door and opens it for each tub. The screens stay short-handed.";
    if (where === "screens") return "Nell helps sort coal, so more of it can be sold. Someone still has to deal with the door.";
    return "Nell helps move tubs. This does not fix the screens, and it does not staff the door.";
  }

  function forecastLead(f) {
    var miss = f.order - f.orderFill;
    if (miss <= 0) return "You can sell " + f.saleable + " tubs and fill the order. Cash after wages and costs: £" + f.cashAfter + ".";
    return "You can sell " + f.saleable + " tubs and miss the order by " + miss + ". Cash after wages and costs: £" + f.cashAfter + ".";
  }

  function chainHtml(f) {
    var dug = f.westOut + f.eastOut;
    var steps = [
      ["Dug", dug, f.saleable < f.order && f.bottleneck === "faces"],
      ["Hauled", f.brought, f.saleable < f.order && (f.bottleneck === "west-door" || f.bottleneck === "west-haul" || f.bottleneck === "east-haul")],
      ["Sorted", f.saleable, f.saleable < f.order && f.bottleneck === "screens"],
      ["Mill wants", f.order, false]
    ];
    return '<ol class="chain">' + steps.map(function (s) {
      return '<li class="' + (s[2] ? "limit" : "") + '"><span>' + s[0] + "</span><b>" + s[1] + "</b></li>";
    }).join("") + "</ol>";
  }

  function plainWhy(w) {
    return w.replace(/lots/g, "tubs").replace(/lot/g, "tub");
  }

  function stat(k, v) { return '<div class="stat"><span>' + k + "</span><b>" + v + "</b></div>"; }
  function fg(k, v, bad) { return "<div><span>" + k + '</span><b class="' + (bad ? "bad" : "") + '">' + v + "</b></div>"; }
  function stepper(label, id) {
    return '<div class="field"><span class="label">' + label + '</span><div class="stepper">' +
      '<button type="button" data-step="' + id + '" data-dir="-1" aria-label="Less ' + id + '">−</button>' +
      '<output id="out-' + id + '">0</output>' +
      '<button type="button" data-step="' + id + '" data-dir="1" aria-label="More ' + id + '">+</button></div></div>';
  }
  function bindStepper(id, value, fn) {
    document.getElementById("out-" + id).textContent = String(value);
    app.querySelectorAll('[data-step="' + id + '"]').forEach(function (btn) {
      btn.onclick = function () {
        var next = Math.max(0, Math.min(6, value + Number(btn.getAttribute("data-dir"))));
        fn(next);
      };
    });
  }
  function choiceBtn(label, pressed, fn) {
    var b = document.createElement("button");
    b.className = "choice";
    b.type = "button";
    b.textContent = label;
    b.setAttribute("aria-pressed", pressed ? "true" : "false");
    b.onclick = fn;
    return b;
  }
  function fillChoices(id, pairs, current, fn) {
    var box = document.getElementById(id);
    pairs.forEach(function (pair) {
      box.appendChild(choiceBtn(pair[1], String(current) === String(pair[0]), function () { fn(pair[0]); }));
    });
  }

  function renderShift() {
    app.innerHTML = "";
    app.appendChild($('<main class="shift-screen"><section class="shift-stage sheet">' +
      '<p class="kicker">A representative shift</p>' +
      "<h2>The tubs go round</h2>" +
      "<p>This is the shift you just planned. Skip it if you only want the accounts.</p>" +
      '<div id="shift-mine" class="mine-pane" style="height:min(52vh,420px)"></div>' +
      '<div class="shift-controls">' +
        '<button class="btn secondary" id="speed-btn">Faster</button>' +
        '<button class="btn" id="skip-btn">Skip to the accounts</button>' +
      "</div></section></main>"));
  }

  function renderAccounts() {
    var r = state.lastReport;
    app.innerHTML = "";
    app.appendChild($('<main class="accounts-screen"><section class="sheet">' +
      '<p class="kicker">' + r.season + " " + r.year + "</p>" +
      "<h2>The accounts</h2>" +
      '<table class="accounts-table">' +
        row("Coal sorted and sold", r.saleable + " tubs") +
        row("Mill order", r.orderFill + " of " + r.forecast.order + " tubs") +
        row("Money in", "£" + r.revenue) +
        row("Wages and costs", "£" + (r.wages + r.forecast.oilCost + r.forecast.timberCost + r.forecast.rehangCost + r.forecast.pumpCost)) +
        row("Cash left", "£" + state.cash) +
        row("Shaw trust", String(state.trust)) +
      "</table>" +
      "<p>" + accountProse(r) + "</p>" +
      "<p>Send money to the owners now, or keep it for wages and repairs next quarter. They want £" + Sim.OWNERS_REQUEST + " across the year. You have sent £" + state.remitted + ".</p>" +
      '<div class="row" id="remit-row"></div>' +
    "</section></main>"));
    [0, 10, 20, 30].forEach(function (n) {
      var b = document.createElement("button");
      b.className = n === 20 ? "btn" : "btn secondary";
      b.textContent = n === 0 ? "Remit nothing" : "Remit £" + n;
      b.disabled = n > Math.max(0, state.cash);
      b.onclick = function () { chooseRemit(n); };
      document.getElementById("remit-row").appendChild(b);
    });
  }

  function accountProse(r) {
    var bits = [];
    if (r.orderFill >= r.forecast.order) bits.push("Harrow Mill has its coal, and has written nothing, which is as close as they come to thanks.");
    else bits.push("The mill is short again. The letter will arrive next quarter, or sooner.");
    if (r.door === "wedged") bits.push("The west door stood open. The east road is named in the deputy's note.");
    if (r.door === "unattended") bits.push("West tubs waited on a door with nobody at the string. " + r.westQueue + " tubs stayed below.");
    if (r.flooded) bits.push("The pump did not hold. Water took five tubs, so the shift sold less than the forecast.");
    if (r.injured) bits.push(r.injured + " was hurt. The book has a line for it. The injury also cost 2 tubs, so the shift sold less than the forecast.");
    if (r.poorAir && !r.plan.dangerMoney) bits.push("No danger money was paid. The Shaw household has noticed the air, and the omission.");
    return bits.join(" ");
  }

  function row(k, v) { return "<tr><td>" + k + "</td><td>" + v + "</td></tr>"; }

  function renderEnd() {
    var end = Sim.endingText(state);
    app.innerHTML = "";
    app.appendChild($('<main class="end-screen"><section class="sheet">' +
      '<p class="kicker">The year, such as it was</p>' +
      "<h2>Two letters</h2>" +
      "<h3>From the shareholders</h3>" +
      "<p>" + end.shareholders + "</p>" +
      "<h3>From the village paper</h3>" +
      "<p>" + end.paper + "</p>" +
      '<div class="row"><button class="btn" id="again-btn">Open the books again</button></div>' +
    "</section></main>"));
    document.getElementById("again-btn").onclick = function () {
      clearSave();
      screen = "title";
      state = null;
      render();
    };
  }

  function render() {
    if (screen === "title") renderTitle();
    else if (screen === "play") renderPlay();
    else if (screen === "shift") renderShift();
    else if (screen === "accounts") renderAccounts();
    else renderEnd();
  }

  document.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && screen === "play") ringBell();
    if ((e.key === "z" || e.key === "Z") && screen === "play") undoPlan();
  });

  render();
})();
