import { test } from "node:test";
import assert from "node:assert/strict";
import { dayTrend, forecastDay, headliners } from "./forecast.js";

const day = (values) => values.map((phones, n) => ({ minute: n * 120, phones }));
const totals = [day([10, 20, 40, 20, 10, 0]), day([11, 22, 44, 22, 11, 0]), day([12.1, 24.2, 48.4, 24.2, 12.1, 0])];

test("trend is the average day-over-day growth", () => {
  assert.ok(Math.abs(dayTrend(totals) - 0.1) < 1e-9);
  assert.equal(dayTrend([totals[0]]), 0);
});

test("forecast keeps the shape, scales to the last day and growth, and has a band", () => {
  const f = forecastDay(totals, [], 0.1);
  assert.equal(f.rows.length, 6);
  assert.deepEqual(f.rows[2].band, [40, 48.4]);
  assert.equal(f.rows[2].forecast, Math.round(48.4 * 1.1));
  assert.deepEqual(f.peak, { minute: 240, phones: Math.round(48.4 * 1.1) });
  assert.ok(f.rows.every((r) => !r.boosted));
});

test("headliner sets (22:00–01:00) boost their slots", () => {
  const sets = [{ start: 120, end: 240 }, { start: 360, end: 480 }];
  assert.deepEqual(headliners(sets), [sets[1]]);
  const f = forecastDay(totals, sets, 0);
  assert.ok(f.rows[3].boosted && !f.rows[1].boosted);
  assert.equal(f.rows[3].forecast, Math.round(24.2 * 1.1));
  assert.equal(f.headliners, 1);
});
