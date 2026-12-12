import { test } from "node:test";
import assert from "node:assert/strict";
import { crowdGrid, dwellMinutes, reportCsv, sponsorReport, sponsorsOf, standDay } from "./analytics.js";
import { DAYS, STEP_MINUTES } from "./history.js";

const points = [
  { id: "s", name: "Scena A", kind: "stage", lat: 0, lon: 0 },
  { id: "b1", name: "Bar Lidl", kind: "bar", lat: 0, lon: 0, sponsor: "Lidl" },
  { id: "b2", name: "Bar Lidl 2", kind: "bar", lat: 0, lon: 0, sponsor: " Lidl " },
  { id: "f", name: "Food; court", kind: "food", lat: 0, lon: 0, sponsor: "Coca-Cola" },
];
const grid = crowdGrid(points);

test("visitors follow Little's law: presence minutes divided by dwell", () => {
  const day = standDay(grid, points[1], 0);
  const presence = day.series.reduce((sum, slot) => sum + slot.phones * STEP_MINUTES, 0);
  assert.equal(day.visitors, Math.round(presence / day.dwell));
  assert.ok(day.visitors > 0);
  assert.equal(day.peak.phones, Math.max(...day.series.map((s) => s.phones)));
});

test("dwell is deterministic and near the kind's base", () => {
  assert.equal(dwellMinutes(points[1], 1), dwellMinutes(points[1], 1));
  const dwell = dwellMinutes(points[0], 0);
  assert.ok(dwell >= 56 && dwell <= 84);
});

test("sponsor report groups stands by trimmed sponsor name", () => {
  assert.deepEqual(sponsorsOf(points), ["Coca-Cola", "Lidl"]);
  const report = sponsorReport(grid, points, "Lidl");
  assert.equal(report.stands.length, 2);
  assert.equal(report.days.length, DAYS);
  assert.equal(report.visitors, report.days.reduce((sum, d) => sum + d.visitors, 0));
  const one = report.days[0];
  assert.equal(one.visitors, one.perStand[0].visitors + one.perStand[1].visitors);
  assert.ok(report.dwell >= 24 && report.dwell <= 36);
});

test("CSV quotes separators and scales to people", () => {
  const csv = reportCsv(sponsorReport(grid, points, "Coca-Cola"), 10);
  const lines = csv.split("\r\n");
  assert.ok(lines[0].startsWith("﻿Sponsor;Stand;"));
  assert.equal(lines.length, 1 + DAYS * grid[0].length);
  assert.ok(lines[1].startsWith('Coca-Cola;"Food; court";1;16:00-16:15;'));
  assert.equal(Number(lines[1].split(";")[5]) % 10, 0);
});
