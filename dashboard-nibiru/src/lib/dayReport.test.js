import { test } from "node:test";
import assert from "node:assert/strict";
import { dayReport, reportText } from "./dayReport.js";
import { crowdGrid } from "./analytics.js";
import { recurringAlerts } from "./alerts.js";
import { forecastDay } from "./forecast.js";
import { DAYS, daySeries, program } from "./history.js";
import { loadPoints } from "./points.js";

const points = loadPoints();
const grid = crowdGrid(points);
const totals = Array.from({ length: DAYS }, (_, d) => daySeries(points, d));
const alerts = recurringAlerts(grid, points, { level: 2, minDays: 2 });
const forecast = forecastDay(totals, program(points, 2), 0.1);
const base = { points, grid, totals, sampling: 10, alerts, forecast, liveDay: 2, sos: [{ id: "A1", ts: 0 }], cycles: [] };

test("simulated days have no incidents or agent data, and say so", () => {
  const r = dayReport({ ...base, day: 0 });
  assert.equal(r.incidente.sos, null);
  assert.equal(r.agenti, null);
  assert.equal(r.maine.zi, "Ziua 2");
  assert.match(reportText(r), /Nu avem incidente/);
});

test("the live day carries SOS and agent stats; last day forecasts day 4", () => {
  const r = dayReport({ ...base, day: 2 });
  assert.equal(r.incidente.sos, 1);
  assert.deepEqual(r.agenti, { cicluri: 0, propuse: 0, aprobateCritic: 0, aprobateOm: 0 });
  assert.equal(r.maine.sursa, "prognoză");
  assert.equal(r.varf.oameni, Math.max(...totals[2].map((s) => s.phones)) * 10);
  assert.ok(r.recomandari.length >= 3 && r.recomandari.length <= 5);
  assert.ok(r.alerteRecurente.every((a) => a.actiune.startsWith("Pregătește")));
});
