import { test } from "node:test";
import assert from "node:assert/strict";
import { forecastZones, remember, localCritique, localDispatch, runCycle, approvedActions, decide, pipelineStats, upcomingStages, festivalMinute, costOf, perceive } from "./pipeline.js";

const roles = (o = {}) => ({
  pază: { assigned: 0, free: 0, needed: 0 },
  medical: { assigned: 0, free: 0, needed: 0 },
  bar: { assigned: 0, free: 0, needed: 0 },
  curățenie: { assigned: 0, free: 0, needed: 0 },
  ...o,
});
const zone = (name, kind, crowd, level, extra = {}) => ({ name, kind, crowd, level, sos: 0, roles: roles(), ...extra });
const MIN = 60_000;

test("prognoza urmează trendul liniar pe istoric", () => {
  // Scena A crește cu 100 de oameni pe minut: peste 10 min ≈ +1000
  const history = [0, 1, 2, 3].map((m) => ({ at: m * MIN, crowd: { "Scena A": 5000 + m * 100, "Bar C": 300 } }));
  const snapshot = { zones: [zone("Scena A", "stage", 5300, "Liber"), zone("Bar C", "bar", 300, "Liber")] };
  const { zones } = forecastZones(history, snapshot);
  assert.equal(zones[0].forecastCrowd, 6300);
  assert.equal(zones[1].forecastCrowd, 300);
  assert.equal(zones[0].boosted, false);
});

test("prognoza e plafonată la dublu și nu scade sub zero", () => {
  const up = [0, 1].map((m) => ({ at: m * MIN, crowd: { X: m ? 1000 : 0 } }));
  assert.equal(forecastZones(up, { zones: [zone("X", "stage", 1000, "Liber")] }).zones[0].forecastCrowd, 2000);
  const down = [0, 1].map((m) => ({ at: m * MIN, crowd: { X: m ? 100 : 1000 } }));
  assert.equal(forecastZones(down, { zones: [zone("X", "stage", 100, "Liber")] }).zones[0].forecastCrowd, 0);
});

test("concertul care începe curând dă ×1,5 și poate escalada nivelul", () => {
  const snapshot = { zones: [zone("Scena A", "stage", 7000, "Liber"), zone("Scena B", "stage", 7000, "Liber")] };
  const history = remember([], snapshot, 0);
  const { zones, escalations } = forecastZones(history, snapshot, ["Scena A"]);
  assert.equal(zones[0].forecastCrowd, 10500);
  assert.equal(zones[0].boosted, true);
  assert.equal(zones[0].forecastLevel, "Aglomerat"); // 10.500 / (π·35²) ≈ 2,7 pers/m²
  assert.equal(zones[1].forecastCrowd, 7000);
  assert.deepEqual(escalations, [{ name: "Scena A", from: "Liber", to: "Aglomerat" }]);
});

test("istoricul păstrează doar ultimele 6 snapshot-uri", () => {
  let h = [];
  for (let i = 0; i < 9; i++) h = remember(h, { zones: [zone("X", "bar", i, "Liber")] }, i);
  assert.equal(h.length, 6);
  assert.equal(h[0].crowd.X, 3);
});

test("seturile din următoarele 30 de minute, după numele scenei", () => {
  const sets = [{ name: "Scena A", start: 100 }, { name: "Scena B", start: 140 }, { name: "Scena D", start: 90 }, { name: "Scena A", start: 120 }];
  assert.deepEqual(upcomingStages(sets, 95), ["Scena A"]);
  assert.equal(festivalMinute(new Date(2026, 11, 12, 17, 30)), 90);
  assert.equal(festivalMinute(new Date(2026, 11, 13, 1, 0)), 540);
});

test("criticul local: respinge SOS, prognoză de risc și mutări peste surplus", () => {
  const snapshot = {
    zones: [
      zone("Scena B", "stage", 500, "Liber", { roles: roles({ pază: { assigned: 4, free: 4, needed: 1 } }) }),
      zone("Scena D", "stage", 500, "Liber", { sos: 1, roles: roles({ pază: { assigned: 3, free: 3, needed: 1 } }) }),
      zone("Bar C", "bar", 800, "Liber", { roles: roles({ pază: { assigned: 3, free: 3, needed: 0 } }) }),
      zone("Scena A", "stage", 15000, "Risc", { roles: roles({ pază: { assigned: 1, free: 1, needed: 15 } }) }),
    ],
  };
  const forecast = [{ name: "Bar C", forecastLevel: "Pericol", forecastCrowd: 3000 }];
  const move = (from, count) => ({ type: "move", role: "pază", count, from, to: "Scena A", priority: "urgent", reason: "x" });
  const verdicts = localCritique(snapshot, forecast, [
    move("Scena B", 2), // ok, surplus 3
    move("Scena B", 2), // doar 1 rămas
    move("Scena D", 1), // SOS
    move("Bar C", 1), // prognoză Pericol
    move("Nicăieri", 1),
    { type: "call_extra", role: "pază", count: 5, from: "", to: "Scena A", priority: "urgent", reason: "x" },
  ]);
  assert.deepEqual(verdicts.map((v) => v.verdict), ["aprobat", "respins", "respins", "respins", "respins", "aprobat"]);
  assert.match(verdicts[1].reason, /doar 1/);
  assert.match(verdicts[2].reason, /SOS/);
  assert.match(verdicts[3].reason, /Pericol/);
  assert.deepEqual(verdicts.map((v) => v.index), [0, 1, 2, 3, 4, 5]);
});

test("dispecerul local folosește nivelul prognozat pentru prioritate", () => {
  const snapshot = {
    zones: [
      zone("Scena A", "stage", 2000, "Liber", { roles: roles({ pază: { assigned: 0, free: 0, needed: 2 } }) }),
      zone("Scena B", "stage", 100, "Liber", { roles: roles({ pază: { assigned: 3, free: 3, needed: 1 } }) }),
    ],
  };
  assert.equal(localDispatch(snapshot)[0].priority, "mare"); // deficit 2
  assert.equal(localDispatch(snapshot, [{ name: "Scena A", forecastLevel: "Pericol" }])[0].priority, "urgent");
});

const snapshot = {
  zones: [
    zone("Scena A", "stage", 9000, "Aglomerat", { sos: 1, roles: roles({ pază: { assigned: 1, free: 1, needed: 10 } }) }),
    zone("Scena B", "stage", 100, "Liber", { roles: roles({ pază: { assigned: 4, free: 4, needed: 1 } }) }),
  ],
};
const aiActions = [
  { type: "move", role: "pază", count: 3, from: "Scena B", to: "Scena A", priority: "urgent", reason: "SOS la Scena A." },
  { type: "move", role: "pază", count: 1, from: "Scena A", to: "Scena B", priority: "normal", reason: "greșit" },
];
const clock = () => { let t = 0; return () => (t += 100); };

test("ciclul cu AI: 5 pași, cost, criticul AI decide, omul aprobă", async () => {
  const updates = [];
  let sentForecast;
  const cycle = await runCycle({
    id: 1, snapshot, history: remember([], snapshot, 0), upcoming: [], now: clock(),
    recommend: async (p) => { sentForecast = p.forecast; return { source: "ai", actions: aiActions, usage: { input_tokens: 1000, output_tokens: 200 } }; },
    critique: async (p) => ({ verdicts: p.actions.map((_, i) => ({ index: i, verdict: i ? "respins" : "aprobat", reason: i ? "Scena A are SOS." : "ok" })), usage: { input_tokens: 500, output_tokens: 100 } }),
    onUpdate: (c) => updates.push(c),
  });
  assert.equal(sentForecast.length, 2);
  assert.equal(updates.length, 9); // 4 pași × (lucrează + gata) + Om
  assert.deepEqual(Object.values(cycle.steps).map((s) => s.status), ["done", "done", "done", "done", "working"]);
  assert.equal(cycle.steps.dispatcher.source, "AI");
  assert.equal(cycle.steps.critic.source, "AI");
  assert.equal(cycle.steps.critic.summary, "1 aprobată · 1 respinsă");
  assert.ok(Math.abs(cycle.steps.dispatcher.cost - costOf({ input_tokens: 1000, output_tokens: 200 })) < 1e-12);
  assert.ok(cycle.ms > 0);
  assert.deepEqual(approvedActions(cycle).map((a) => a.index), [0]);

  const after = decide(cycle, 0, "aprobat", 10_000);
  assert.equal(after.steps.human.status, "done");
  assert.equal(after.steps.human.summary, "1 aprobată de om");
  assert.ok(after.steps.human.ms > 0);
  const stats = pipelineStats([after]);
  assert.deepEqual({ runs: stats.runs, proposed: stats.proposed, critic: stats.critic, human: stats.human }, { runs: 1, proposed: 2, critic: 1, human: 1 });
  assert.ok(stats.cost > 0);
});

test("ciclul fără server: reguli locale la Dispecer și Critic", async () => {
  const fail = async () => { throw new Error("fără server"); };
  const cycle = await runCycle({ id: 2, snapshot, history: [], upcoming: [], now: clock(), recommend: fail, critique: fail });
  assert.equal(cycle.steps.dispatcher.source, "reguli");
  assert.equal(cycle.steps.critic.source, "reguli");
  assert.ok(cycle.steps.dispatcher.output.length > 0);
  assert.equal(cycle.steps.critic.output.length, cycle.steps.dispatcher.output.length);
  assert.equal(cycle.steps.dispatcher.cost, null);
  // nicio acțiune aprobată nu ia oameni din zona cu SOS
  for (const { action } of approvedActions(cycle)) assert.notEqual(action.from, "Scena A");
  assert.equal(pipelineStats([cycle]).cost, 0);
});

test("verdictele AI invalide trec pe criticul local", async () => {
  const cycle = await runCycle({
    id: 3, snapshot, history: [], upcoming: [], now: clock(),
    recommend: async () => ({ source: "ai", actions: aiActions }),
    critique: async () => ({ verdicts: [{ index: 0, verdict: "poate", reason: "" }] }),
  });
  assert.equal(cycle.steps.critic.source, "reguli");
  assert.deepEqual(cycle.steps.critic.output.map((v) => v.verdict), ["aprobat", "respins"]);
});

test("fără acțiuni: criticul nu are ce verifica, omul nu așteaptă", async () => {
  const calm = { zones: [zone("X", "bar", 0, "Liber")] };
  let called = false;
  const cycle = await runCycle({ id: 4, snapshot: calm, history: [], upcoming: [], now: clock(), recommend: async () => ({ source: "ai", actions: [] }), critique: async () => { called = true; return { verdicts: [] }; } });
  assert.equal(called, false);
  assert.equal(cycle.steps.critic.summary, "nimic de verificat");
  assert.equal(cycle.steps.human.status, "done");
  assert.equal(cycle.steps.human.summary, "nimic de decis");
  assert.equal(perceive(calm), "1 zone · 0 oameni · 0 SOS");
});
