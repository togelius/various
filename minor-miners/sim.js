/* Minor Miners — simulation. No DOM. Works in the browser and in Node. */
(function (root) {
  "use strict";

  var QUARTERS = [
    {
      id: 0,
      season: "Spring",
      year: 1842,
      order: 16,
      millPrice: 2,
      spotPrice: 1,
      oilPrice: 1,
      timberPrice: 2,
      post: [
        "Harrow Mill writes that the last delivery was short by four tubs, and that they have noticed.",
        "Deputy's report, written this morning: Nell Shaw, nine, is on the west door. The screens are one pair of hands short. The pump is wheezing, but it is wheezing in time.",
        "The owners expect a working pit and a remittance. They do not ask how the air is."
      ]
    },
    {
      id: 1,
      season: "Summer",
      year: 1842,
      order: 18,
      millPrice: 2,
      spotPrice: 1,
      oilPrice: 1,
      timberPrice: 2,
      post: [
        "The mill will take eighteen tubs this quarter, and has found a second supplier in case you cannot.",
        "A note from the canal office: ice is not expected before November. This is not the same as a promise.",
        "Martha on the screens says the slack heap is taller than the chapel. She does not say this as praise."
      ]
    },
    {
      id: 2,
      season: "Autumn",
      year: 1842,
      order: 20,
      millPrice: 2,
      spotPrice: 1,
      oilPrice: 2,
      timberPrice: 2,
      warning: "oil",
      post: [
        "Lamp oil is quoted at two pounds the cask for next quarter. The chandler blames the weather, as chandlers do.",
        "Harrow Mill wants twenty tubs. They enclose a copy of the spring complaint, in case you have forgotten it.",
        "Jack Pugh asks whether the east road will still have air in it after the door is seen to."
      ]
    },
    {
      id: 3,
      season: "Winter",
      year: 1842,
      order: 18,
      millPrice: 2,
      spotPrice: 1,
      oilPrice: 2,
      timberPrice: 3,
      warning: "ice",
      post: [
        "Ice on the canal. Timber will be three pounds the load if the boats stop. The letter is dated last week.",
        "The pump has been speaking in a lower voice. The deputy recommends an overhaul, and then recommends it again.",
        "Four quarters are nearly up. The owners will want their figure. The village will want the names."
      ]
    }
  ];

  var PEOPLE = {
    nell: { name: "Nell Shaw", age: 9, role: "trapper" },
    tom: { name: "Tom Shaw", age: 34, role: "hewer, west" },
    jack: { name: "Jack Pugh", age: 41, role: "hewer, east" },
    will: { name: "Will Pugh", age: 12, role: "hurrier, east" },
    martha: { name: "Martha Cole", age: 52, role: "screens" }
  };

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function money(n) {
    var sign = n < 0 ? "-" : "";
    var v = Math.abs(n);
    return sign + "£" + v;
  }

  function defaultPlan(state) {
    return {
      nell: state.nell,
      door: state.door === "selfClosing" ? "selfClosing" : state.doorPlan || "staffed",
      shift: 9,
      buyOil: 0,
      buyTimber: 0,
      pump: "none",
      dangerMoney: false,
      rehang: false
    };
  }

  function newGame(seed) {
    var s = (seed == null ? Date.now() : seed) >>> 0;
    return {
      seed: s,
      quarter: 0,
      cash: 55,
      credit: 20,
      oil: 5,
      timber: 4,
      pump: 72,
      pumpPatched: false,
      door: "staffed",
      doorPlan: "staffed",
      nell: "door",
      trust: 60,
      remitted: 0,
      injuries: [],
      floods: 0,
      missedOrders: 0,
      metOrders: 0,
      walkedOut: false,
      history: [],
      lastReport: null,
      over: false,
      ending: null
    };
  }

  function doorState(state, plan) {
    if (plan.rehang || state.door === "selfClosing") return "selfClosing";
    if (plan.door === "wedged") return "wedged";
    if (plan.nell === "door") return "staffed";
    return "unattended";
  }

  function wagesFor(plan) {
    var wages = 5 + 5 + 2 + 1 + 3; // Tom, Jack, Will, Nell, Martha
    if (plan.shift === 11) wages += 3;
    if (plan.dangerMoney) wages += 6;
    return wages;
  }

  function forecast(state, plan) {
    var q = QUARTERS[state.quarter];
    var door = doorState(state, plan);
    var notes = [];
    var namesInBadAir = [];

    var oilPrice = q.oilPrice;
    var timberPrice = q.timberPrice;
    var oilCost = (plan.buyOil || 0) * oilPrice;
    var timberCost = (plan.buyTimber || 0) * timberPrice;
    var rehangCost = plan.rehang && state.door !== "selfClosing" ? 8 : 0;
    var rehangTimber = plan.rehang && state.door !== "selfClosing" ? 2 : 0;
    var pumpCost = plan.pump === "overhaul" ? 12 : plan.pump === "patch" ? 3 : 0;
    var pumpTimber = plan.pump === "overhaul" ? 2 : 0;

    var oilAfterBuy = state.oil + (plan.buyOil || 0);
    var timberAfterBuy = state.timber + (plan.buyTimber || 0);
    var oilNeed = plan.shift === 11 ? 3 : 2;
    var oilShort = oilAfterBuy < oilNeed;
    var timberLeft = timberAfterBuy - rehangTimber - pumpTimber;
    var canRehang = !plan.rehang || state.door === "selfClosing" || (timberAfterBuy >= rehangTimber && state.cash - oilCost - timberCost >= 0);
    var canPump = timberAfterBuy - rehangTimber >= pumpTimber;

    var westAir = 74;
    var eastAir = 76;
    if (door === "wedged") {
      westAir = 82;
      eastAir = 38;
      notes.push("The west door is wedged open. The east road loses its air.");
    } else if (door === "unattended") {
      westAir = 58;
      eastAir = 70;
      notes.push("Nobody is on the west door. The tubs wait, and the west air thins.");
    } else if (door === "selfClosing") {
      westAir = 76;
      eastAir = 78;
      notes.push("The door shuts itself. Nell is not required to sit in the dark.");
    } else {
      notes.push("Nell, or the door as it stands, keeps the west road shut between tubs.");
    }
    if (plan.shift === 11) {
      westAir -= 10;
      eastAir -= 12;
      notes.push("Eleven hours. More coal, worse air, and a longer chance of someone being hurt.");
    }
    if (oilShort) {
      westAir -= 14;
      eastAir -= 14;
      notes.push("Lamp oil is short. The faces will work in a poorer light and a poorer air.");
    }
    westAir = Math.max(12, westAir);
    eastAir = Math.max(12, eastAir);

    if (eastAir < 50) {
      namesInBadAir.push(PEOPLE.jack.name, PEOPLE.will.name);
    }
    if (westAir < 50) namesInBadAir.push(PEOPLE.tom.name);
    if (door === "staffed" && plan.nell === "door" && westAir < 55) namesInBadAir.push(PEOPLE.nell.name);
    if (plan.nell === "haulage" && westAir < 50) namesInBadAir.push(PEOPLE.nell.name);

    var westOut = 16;
    var eastOut = 14;
    if (plan.shift === 11) {
      westOut += 4;
      eastOut += 3;
    }
    if (westAir < 50) westOut = Math.round(westOut * 0.7);
    if (eastAir < 50) eastOut = Math.round(eastOut * 0.55);
    if (eastAir < 40) eastOut = Math.max(4, eastOut - 2);
    if (plan.rehang && state.door !== "selfClosing") {
      westOut = Math.max(0, westOut - 3);
      notes.push("The road crew spends the quarter on the door. The west face is three tubs lighter.");
    }
    if (state.trust < 25 && state.trust > 0) {
      westOut = Math.round(westOut * 0.85);
      eastOut = Math.round(eastOut * 0.85);
      notes.push("The Shaws are working to rule. Output is down, politely.");
    }
    if (state.walkedOut || state.trust <= 0) {
      westOut = 0;
      notes.push("The Shaw household has gone to the other pit. The west face is quiet.");
    }

    var westHaul = door === "unattended" ? 7 : 18;
    if (plan.nell === "haulage") westHaul += 4;
    var eastHaul = eastAir < 50 ? 10 : 16;

    var pumpAfter = state.pump - (plan.shift === 11 ? 16 : 12);
    if (plan.pump === "patch") pumpAfter += 14;
    if (plan.pump === "overhaul") pumpAfter = 92;
    var floodRisk = 0;
    if (pumpAfter < 45) floodRisk = 0.18;
    if (pumpAfter < 30) floodRisk = 0.4;
    if (plan.pump === "patch" && state.pump < 40) floodRisk += 0.12;
    if (pumpAfter < 35) {
      westHaul = Math.round(westHaul * 0.7);
      eastHaul = Math.round(eastHaul * 0.7);
      notes.push("Water is standing in the lowest roads. Haulage will be slower even if the pump holds.");
    }

    var westDelivered = Math.min(westOut, westHaul);
    var eastDelivered = Math.min(eastOut, eastHaul);
    var westQueue = Math.max(0, westOut - westDelivered);
    var eastQueue = Math.max(0, eastOut - eastDelivered);
    var engine = 28;
    var brought = Math.min(westDelivered + eastDelivered, engine);

    var screens = 12;
    if (plan.nell === "screens") screens = 20;
    if (oilShort) screens -= 3;
    var saleable = Math.min(brought, screens);
    var screenQueue = Math.max(0, brought - saleable);

    var orderFill = Math.min(saleable, q.order);
    var surplus = Math.max(0, saleable - q.order);
    var bonus = orderFill >= q.order ? 5 : 0;
    var revenue = orderFill * q.millPrice + surplus * q.spotPrice + bonus;
    var wages = wagesFor(plan);
    var pumpCoal = 2;
    var costs = wages + oilCost + timberCost + rehangCost + pumpCost;
    var cashAfter = state.cash + revenue - costs;
    var oilEnd = Math.max(0, oilAfterBuy - oilNeed);
    var timberEnd = Math.max(0, timberLeft);

    var injuryRisk = 0.04;
    if (plan.shift === 11) injuryRisk += 0.1;
    if (eastAir < 50 || westAir < 50) injuryRisk += 0.12;
    if (eastAir < 40) injuryRisk += 0.1;
    if (oilShort) injuryRisk += 0.06;

    var bottleneck = "none";
    if (westQueue > 0 && door === "unattended") bottleneck = "west-door";
    else if (screenQueue > 0) bottleneck = "screens";
    else if (westQueue > 0) bottleneck = "west-haul";
    else if (eastQueue > 0) bottleneck = "east-haul";
    else if (saleable < q.order) bottleneck = "faces";

    var why = [];
    if (door === "unattended") why.push("Nobody is opening the west door, so " + westQueue + " tubs wait below.");
    if (door === "wedged") why.push("The west door is wedged open. East air is " + eastAir + ", which is poor for Jack Pugh and Will Pugh.");
    if (plan.nell !== "screens" && brought > screens) why.push("The screens can sort " + screens + " tubs. " + brought + " tubs are coming up, so some coal cannot be sold.");
    if (plan.nell === "screens") why.push("With Nell sorting, the screens can handle 20 tubs instead of 12.");
    if (saleable >= q.order) why.push("The mill wants " + q.order + " tubs. This plan can fill that order, and a filled order pays £5 extra.");
    else why.push("The mill wants " + q.order + " tubs. This plan can sell only " + saleable + ".");

    return {
      quarter: q,
      door: door,
      westAir: westAir,
      eastAir: eastAir,
      westOut: westOut,
      eastOut: eastOut,
      westHaul: westHaul,
      eastHaul: eastHaul,
      westDelivered: westDelivered,
      eastDelivered: eastDelivered,
      westQueue: westQueue,
      eastQueue: eastQueue,
      engine: engine,
      brought: brought,
      screens: screens,
      saleable: saleable,
      screenQueue: screenQueue,
      order: q.order,
      orderFill: orderFill,
      surplus: surplus,
      bonus: bonus,
      revenue: revenue,
      wages: wages,
      oilCost: oilCost,
      timberCost: timberCost,
      rehangCost: rehangCost,
      pumpCost: pumpCost,
      pumpCoal: pumpCoal,
      costs: costs,
      cashAfter: cashAfter,
      oilNeed: oilNeed,
      oilEnd: oilEnd,
      timberEnd: timberEnd,
      oilShort: oilShort,
      pumpAfter: pumpAfter,
      floodRisk: floodRisk,
      injuryRisk: injuryRisk,
      namesInBadAir: namesInBadAir,
      bottleneck: bottleneck,
      notes: notes,
      why: why,
      wagesDetail: wages,
      canAfford: state.cash + state.credit >= costs,
      timberOk: timberLeft >= 0 && canPump && canRehang,
      rehangTimber: rehangTimber,
      pumpTimber: pumpTimber
    };
  }

  function pickInjured(state, plan, f, rng) {
    var pool = [];
    if (f.eastAir < 50) pool.push(PEOPLE.jack, PEOPLE.will);
    if (f.westAir < 50) pool.push(PEOPLE.tom);
    if (plan.nell === "door" || plan.nell === "haulage") pool.push(PEOPLE.nell);
    if (plan.shift === 11) pool.push(PEOPLE.tom, PEOPLE.jack);
    if (!pool.length) pool.push(PEOPLE.will, PEOPLE.tom);
    return pool[Math.floor(rng() * pool.length)];
  }

  function commit(state, plan) {
    var next = clone(state);
    var f = forecast(state, plan);
    var rng = mulberry32((state.seed + state.quarter * 997 + 17) >>> 0);
    var q = QUARTERS[state.quarter];

    if (!f.canAfford || !f.timberOk) {
      return { ok: false, reason: !f.timberOk ? "Not enough timber for that work." : "The cash and the credit will not stretch to that.", state: state, forecast: f };
    }

    next.oil = state.oil + (plan.buyOil || 0);
    next.timber = state.timber + (plan.buyTimber || 0);
    next.cash -= f.oilCost + f.timberCost + f.rehangCost + f.pumpCost;
    next.oil = f.oilEnd;
    next.timber = f.timberEnd;
    next.nell = plan.nell;
    next.door = f.door === "selfClosing" ? "selfClosing" : plan.door === "wedged" ? "wedged" : "staffed";
    next.doorPlan = next.door;
    next.pump = Math.max(8, f.pumpAfter);
    next.pumpPatched = plan.pump === "patch";

    var flooded = rng() < f.floodRisk;
    var saleable = f.saleable;
    var westQueue = f.westQueue;
    if (flooded) {
      saleable = Math.max(0, saleable - 5);
      next.floods += 1;
      next.pump = Math.max(8, next.pump - 10);
    }

    var injured = null;
    if (rng() < f.injuryRisk) {
      injured = pickInjured(state, plan, f, rng);
      next.injuries.push({ name: injured.name, quarter: q.season + " " + q.year, shift: plan.shift });
      saleable = Math.max(0, saleable - 2);
    }

    var orderFill = Math.min(saleable, q.order);
    var surplus = Math.max(0, saleable - q.order);
    var bonus = orderFill >= q.order ? 5 : 0;
    var revenue = orderFill * q.millPrice + surplus * q.spotPrice + bonus;
    if (orderFill >= q.order) next.metOrders += 1;
    else next.missedOrders += 1;

    next.cash += revenue;
    next.cash -= f.wages;

    var trustDelta = 0;
    var poorAir = f.eastAir < 50 || f.westAir < 50;
    if (poorAir && !plan.dangerMoney) trustDelta -= 15;
    if (poorAir && plan.dangerMoney) trustDelta -= 4;
    if (!poorAir) trustDelta += 2;
    if (plan.dangerMoney) trustDelta += 10;
    if (next.cash < 0) trustDelta -= 15;
    if (injured && injured.name.indexOf("Shaw") !== -1) trustDelta -= 8;
    if (plan.nell === "door" && plan.shift === 11) trustDelta -= 3;
    next.trust = Math.max(0, Math.min(100, next.trust + trustDelta));
    if (next.trust <= 0) next.walkedOut = true;

    var report = {
      season: q.season,
      year: q.year,
      plan: clone(plan),
      forecast: f,
      flooded: flooded,
      injured: injured ? injured.name : null,
      saleable: saleable,
      orderFill: orderFill,
      surplus: surplus,
      bonus: bonus,
      revenue: revenue,
      wages: f.wages,
      costs: f.costs,
      cash: next.cash,
      trust: next.trust,
      westQueue: westQueue,
      door: f.door,
      eastAir: f.eastAir,
      westAir: f.westAir,
      pump: next.pump,
      oil: next.oil,
      timber: next.timber,
      poorAir: poorAir
    };
    next.lastReport = report;
    next.history.push(report);
    next.quarter += 1;
    if (next.cash < -next.credit) {
      next.over = true;
      next.ending = "replaced";
    } else if (next.quarter >= QUARTERS.length) {
      next.over = true;
      next.ending = "year";
    }
    return { ok: true, state: next, report: report, forecast: f };
  }

  function remit(state, amount) {
    var next = clone(state);
    var pay = Math.max(0, Math.min(amount | 0, Math.max(0, next.cash)));
    next.cash -= pay;
    next.remitted += pay;
    if (next.lastReport) next.lastReport.remitted = pay;
    return next;
  }

  var OWNERS_REQUEST = 100;

  function endingText(state) {
    var injured = state.injuries.map(function (i) { return i.name; });
    var unique = [];
    injured.forEach(function (n) { if (unique.indexOf(n) === -1) unique.push(n); });
    var shareholders;
    if (state.ending === "replaced") {
      shareholders = "The owners have replaced the manager. The pit is still there. The figure was not.";
    } else if (state.remitted >= OWNERS_REQUEST) {
      shareholders = "The shareholders acknowledge £" + state.remitted + " remitted against a request of £" + OWNERS_REQUEST + ". They describe the year as satisfactory, which is the highest word they use.";
    } else {
      shareholders = "The shareholders note £" + state.remitted + " remitted against a request of £" + OWNERS_REQUEST + ". They do not describe the year as satisfactory.";
    }
    var paperBits = [];
    paperBits.push("Little Hope Colliery finished the year with £" + state.cash + " in the office and £" + state.remitted + " sent up to the owners.");
    if (unique.length) paperBits.push("Hurt on the books: " + unique.join(", ") + ".");
    else paperBits.push("No injury was entered in the deputy's book. The deputy has underlined the word entered.");
    if (state.walkedOut) paperBits.push("The Shaw household has left for the other pit.");
    else paperBits.push("The Shaw household is still in the cottages. Nell Shaw is " + (state.nell === "door" ? "still on the door" : state.nell === "screens" ? "on the screens" : "on haulage") + ".");
    if (state.floods) paperBits.push("The lower roads flooded " + state.floods + (state.floods === 1 ? " time." : " times."));
    if (state.door === "selfClosing") paperBits.push("The west door now shuts itself, which the paper calls a small improvement and the carpenter calls a bill.");
    else if (state.history.some(function (h) { return h.door === "wedged"; })) paperBits.push("For at least one quarter the west door stood wedged open, and the east road had the air of a closed room.");
    paperBits.push("Orders filled: " + state.metOrders + ". Orders missed: " + state.missedOrders + ".");
    return { shareholders: shareholders, paper: paperBits.join(" ") };
  }

  var api = {
    QUARTERS: QUARTERS,
    PEOPLE: PEOPLE,
    newGame: newGame,
    defaultPlan: defaultPlan,
    forecast: forecast,
    commit: commit,
    remit: remit,
    endingText: endingText,
    OWNERS_REQUEST: OWNERS_REQUEST,
    doorState: doorState,
    money: money,
    clone: clone
  };

  root.MinorSim = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
