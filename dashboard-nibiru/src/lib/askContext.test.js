import { test } from "node:test";
import assert from "node:assert/strict";
import { askContext } from "./askContext.js";
import { crowdGrid, sponsorReport } from "./analytics.js";
import { DAYS } from "./history.js";
import { loadPoints } from "./points.js";

const points = loadPoints().map((p) => (p.name === "Bar Lidl" ? { ...p, sponsor: " Lidl " } : p));
const grid = crowdGrid(points);
const context = askContext({ points, grid, sampling: 10 });

test("context stays compact and keeps the screen's numbers", () => {
  const size = JSON.stringify(context).length;
  assert.ok(size < 30_000, `${size} bytes`);
  assert.equal(context.zile.length, DAYS);
  assert.equal(context.zile[0].peOre.length, 12);
  assert.equal(context.zile[1].varf.oameni, Math.max(...context.zile[1].peOre.map((h) => h.oameniMaxim)));
  assert.equal(context.puncte.length, points.length);
});

test("sponsor numbers match the sponsor report, scaled by sampling", () => {
  const report = sponsorReport(grid, points, "Lidl");
  assert.deepEqual(context.sponsori.map((s) => s.sponsor), ["Lidl"]);
  assert.equal(context.sponsori[0].vizite, report.visitors * 10);
  assert.deepEqual(context.sponsori[0].standuri, ["Bar Lidl"]);
});

test("places are sorted by visits and kind totals add up", () => {
  const visits = context.locuri.map((p) => p.vizite);
  assert.deepEqual(visits, [...visits].sort((a, b) => b - a));
  const bars = context.locuri.filter((p) => p.tip === "bar").reduce((s, p) => s + p.vizite, 0);
  assert.equal(context.vizitePeTip.bar.total, bars);
});

test("context carries recurring alerts and tomorrow's forecast", () => {
  assert.ok(context.alerteRecurente.length > 0);
  assert.ok(context.alerteRecurente.every((a) => a.actiune.startsWith("Pregătește")));
  assert.equal(context.prognozaMaine.zi, "Ziua 4");
  assert.equal(context.prognozaMaine.peOre.length, 12);
  const custom = askContext({ points, grid, sampling: 10, settings: { growth: 0.5 } });
  assert.equal(custom.prognozaMaine.cresterePct, 50);
  assert.ok(custom.prognozaMaine.varf.oameni > context.prognozaMaine.varf.oameni);
});
