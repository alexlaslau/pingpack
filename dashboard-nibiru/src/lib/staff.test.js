import { test } from "node:test";
import assert from "node:assert/strict";
import { makeStaff, staffingSnapshot, ruleRecommendations, validateActions, applyAction, BREAK_MS } from "./staff.js";

const points = [
  { id: "a", name: "Scena A", kind: "stage", lat: 43.96285, lon: 28.642989 },
  { id: "b", name: "Scena B", kind: "stage", lat: 43.964641, lon: 28.646324 },
  { id: "c", name: "Bar C", kind: "bar", lat: 43.965868, lon: 28.641006 },
];
const agent = (id, role, pointId) => ({ id, name: id, role, pointId, free: true });
const now = 1_000_000;

test("snapshot-ul numără oamenii, agenții și SOS-urile pe zone", () => {
  const staff = [agent("p1", "pază", "a"), agent("p2", "pază", "b"), agent("p3", "pază", "b"), agent("p4", "pază", "b")];
  const sos = [{ lat: 43.96286, lon: 28.64299 }];
  const { zones } = staffingSnapshot({ points, crowd: { a: 3500, b: 100 }, staff, sos, now });
  const [a, b, c] = zones;
  assert.deepEqual(a.roles.pază, { assigned: 1, free: 1, needed: 5 }); // 4 din aglomerație + 1 pentru SOS
  assert.equal(a.sos, 1);
  assert.equal(a.roles.medical.needed, 3); // 2 + 1 pentru SOS
  assert.deepEqual(b.roles.pază, { assigned: 3, free: 3, needed: 1 });
  assert.equal(b.roles.bar.needed, 0); // la scenă nu e nevoie de barmani
  assert.equal(c.crowd, 0);
});

test("regulile mută întâi surplusul, apoi cheamă extra, și pun SOS-ul primul", () => {
  const staff = [agent("p1", "pază", "a"), agent("p2", "pază", "b"), agent("p3", "pază", "b"), agent("p4", "pază", "b")];
  const snapshot = staffingSnapshot({ points, crowd: { a: 3500, b: 100 }, staff, sos: [{ lat: 43.96286, lon: 28.64299 }], now });
  const actions = ruleRecommendations(snapshot);
  const guard = actions.filter((x) => x.role === "pază");
  assert.deepEqual(guard.map(({ type, count, from, to }) => ({ type, count, from, to })), [
    { type: "move", count: 2, from: "Scena B", to: "Scena A" },
    { type: "call_extra", count: 2, from: "", to: "Scena A" },
  ]);
  assert.ok(actions.every((x) => x.to !== "Scena A" || x.priority === "urgent"));
  assert.ok(actions.length <= 5);
  assert.deepEqual(validateActions(actions, snapshot), actions); // regulile trec de propria validare
});

test("o zonă goală cu agenți liberi primește pauză", () => {
  const staff = [agent("b1", "bar", "c"), agent("b2", "bar", "c")];
  const snapshot = staffingSnapshot({ points, crowd: {}, staff, now });
  const [action] = ruleRecommendations(snapshot);
  assert.equal(action.type, "send_break");
  assert.equal(action.count, 2);
  assert.equal(action.from, "Bar C");
});

test("validarea aruncă zone inventate, numere peste surplus și surplusul folosit de două ori", () => {
  const staff = [agent("p1", "pază", "b"), agent("p2", "pază", "b")];
  const snapshot = staffingSnapshot({ points, crowd: { a: 3000, b: 100 }, staff, now });
  const base = { role: "pază", priority: "mare", reason: "Motiv." };
  const valid = validateActions([
    { ...base, type: "move", count: 1, from: "Scena Z", to: "Scena A" },
    { ...base, type: "move", count: 5, from: "Scena B", to: "Scena A" },
    { ...base, type: "move", count: 1, from: "Scena B", to: "Scena A" },
    { ...base, type: "move", count: 1, from: "Scena B", to: "Scena A" },
    { ...base, type: "call_extra", count: 2, from: "", to: "Scena A" },
    { ...base, type: "fly", count: 1, from: "Scena B", to: "Scena A" },
  ], snapshot);
  assert.deepEqual(valid.map((x) => x.type), ["move", "call_extra"]);
});

test("aplicarea mută agenți liberi, trimite în pauză și adaugă extra", () => {
  const staff = [agent("p1", "pază", "b"), agent("p2", "pază", "b"), agent("p3", "pază", "a")];
  const moved = applyAction(staff, { type: "move", role: "pază", count: 1, from: "Scena B", to: "Scena A" }, points, now);
  assert.deepEqual(moved.map((x) => x.pointId), ["a", "b", "a"]);
  const rested = applyAction(moved, { type: "send_break", role: "pază", count: 1, from: "Scena B" }, points, now);
  assert.equal(rested[1].free, false);
  assert.equal(staffingSnapshot({ points, crowd: {}, staff: rested, now }).zones[1].roles.pază.assigned, 0);
  assert.equal(staffingSnapshot({ points, crowd: {}, staff: rested, now: now + BREAK_MS }).zones[1].roles.pază.free, 1);
  const called = applyAction(rested, { type: "call_extra", role: "medical", count: 2, to: "Scena A" }, points, now);
  assert.equal(called.filter((x) => x.role === "medical" && x.pointId === "a").length, 2);
});

test("echipa de start are 25 de oameni pe punctele hărții", () => {
  const names = ["Scena A", "Scena B", "Scena D", "Intrare Nord", "Intrare Sud", "Medical", "WC Vest", "WC Nord", "WC Scena A", "Bar C", "Bar F", "Bar Nord", "Bar Lidl", "Bar Central", "Bar J", "Bar VIP", "Food court central"];
  assert.equal(makeStaff(names.map((name, i) => ({ id: String(i), name }))).length, 25);
});
