const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const Sim = require("../sim.js");

function plan(state, patch) {
  return Object.assign(Sim.defaultPlan(state), patch);
}

describe("opening dilemma", () => {
  it("misses the mill order if Nell stays on the door", () => {
    const state = Sim.newGame(1);
    const f = Sim.forecast(state, plan(state, { nell: "door", door: "staffed" }));
    assert.equal(f.screens, 12);
    assert.ok(f.saleable < f.order);
    assert.equal(f.bottleneck, "screens");
  });

  it("backs the west face up if Nell leaves the door unattended", () => {
    const state = Sim.newGame(1);
    const f = Sim.forecast(state, plan(state, { nell: "screens", door: "staffed" }));
    assert.equal(f.door, "unattended");
    assert.ok(f.westQueue > 0);
    assert.equal(f.bottleneck, "west-door");
  });

  it("clears the west queue when the door is wedged, and fouls the east air", () => {
    const state = Sim.newGame(1);
    const f = Sim.forecast(state, plan(state, { nell: "screens", door: "wedged" }));
    assert.equal(f.westQueue, 0);
    assert.ok(f.eastAir < 50);
    assert.ok(f.namesInBadAir.includes("Jack Pugh"));
    assert.ok(f.namesInBadAir.includes("Will Pugh"));
    assert.ok(f.saleable >= f.order);
  });

  it("lets a self-closing door keep both air and the screens", () => {
    const state = Sim.newGame(1);
    const f = Sim.forecast(state, plan(state, { nell: "screens", rehang: true }));
    assert.equal(f.door, "selfClosing");
    assert.equal(f.westQueue, 0);
    assert.ok(f.eastAir >= 50);
    assert.equal(f.rehangCost, 8);
    assert.ok(f.westOut < 16);
  });
});

describe("shift, pump, and money", () => {
  it("eleven hours raise output and worsen air", () => {
    const state = Sim.newGame(1);
    const nine = Sim.forecast(state, plan(state, { shift: 9 }));
    const eleven = Sim.forecast(state, plan(state, { shift: 11 }));
    assert.ok(eleven.westOut > nine.westOut);
    assert.ok(eleven.eastAir < nine.eastAir);
    assert.ok(eleven.injuryRisk > nine.injuryRisk);
  });

  it("an overhaul restores the pump", () => {
    const state = Sim.newGame(1);
    state.pump = 36;
    const f = Sim.forecast(state, plan(state, { pump: "overhaul" }));
    assert.equal(f.pumpAfter, 92);
    assert.equal(f.pumpCost, 12);
  });

  it("is deterministic for a given seed", () => {
    const a = Sim.commit(Sim.newGame(99), plan(Sim.newGame(99), { nell: "screens", door: "wedged", shift: 11 }));
    const b = Sim.commit(Sim.newGame(99), plan(Sim.newGame(99), { nell: "screens", door: "wedged", shift: 11 }));
    assert.equal(a.report.injured, b.report.injured);
    assert.equal(a.report.flooded, b.report.flooded);
    assert.equal(a.state.cash, b.state.cash);
  });

  it("can finish four quarters", () => {
    let state = Sim.newGame(3);
    const steps = [
      { nell: "screens", rehang: true },
      { nell: "screens", buyOil: 2 },
      { nell: "screens", buyOil: 3, pump: "patch" },
      { nell: "screens", buyOil: 2, pump: "overhaul", buyTimber: 2 }
    ];
    for (const step of steps) {
      const result = Sim.commit(state, plan(state, step));
      assert.equal(result.ok, true);
      state = Sim.remit(result.state, 15);
    }
    assert.equal(state.over, true);
    assert.equal(state.ending, "year");
    assert.equal(state.history.length, 4);
    const end = Sim.endingText(state);
    assert.match(end.shareholders, /shareholders/i);
    assert.match(end.paper, /Little Hope/);
  });
});
