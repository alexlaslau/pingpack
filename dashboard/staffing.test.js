import assert from "node:assert/strict";
import { recommendMoves } from "./staffing.js";
import { describeMove } from "./move-text.js";

const guard = (id, zone, x, y, free = true) => ({ id, role: "guard", zone, x, y, free });

const toMainStage = recommendMoves({
  crowdByZone: { "Scena principală": 600 },
  staff: [
    guard("P1", "Scena principală", 500, 175),
    guard("P2", "Camping", 100, 780),
    guard("P3", "Camping", 300, 620),
    guard("P4", "Camping", 215, 700),
  ],
  norms: { guard: 250 },
});
assert.equal(toMainStage.length, 1);
assert.deepEqual(toMainStage[0].agents, ["P3", "P4"]);
assert.equal(
  describeMove(toMainStage[0]),
  "Mută 2 agenți de pază de la Camping la Scena principală: 1 agent la 600 de oameni față de norma 1 la 250.",
);

const busiestFirst = recommendMoves({
  crowdByZone: { "Scena 2": 300, "Food court": 150 },
  staff: [
    guard("P1", "Scena 2", 850, 390),
    guard("P2", "Camping", 215, 700, false),
    guard("P3", "Camping", 215, 700),
  ],
  norms: { guard: 100 },
});
assert.deepEqual(busiestFirst.map(({ to, agents }) => [to, agents]), [["Food court", ["P3"]]]);
assert.equal(
  describeMove(busiestFirst[0]),
  "Mută 1 agent de pază de la Camping la Food court: niciun agent de pază la 150 de oameni față de norma 1 la 100.",
);

assert.deepEqual(
  recommendMoves({
    crowdByZone: { WC: 80 },
    staff: [guard("P1", "WC", 745, 665), guard("P2", "Camping", 215, 700)],
    norms: { guard: 100 },
  }),
  [],
);

assert.deepEqual(
  recommendMoves({
    crowdByZone: { WC: 110 },
    staff: [guard("P1", "WC", 745, 665), guard("P2", "Camping", 215, 700)],
    norms: { guard: 100 },
  }),
  [],
);

assert.match(
  describeMove({ role: "medic", from: "Camping", to: "WC", agents: Array(20).fill("M"), crowd: 1, assigned: 1, peoplePerAgent: 200 }),
  /^Mută 20 de medici .*1 medic la 1 om/,
);

console.log("staffing: toate verificările trec");
