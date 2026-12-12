import test from "node:test";
import assert from "node:assert/strict";
import { DAY_MINUTES, STEP_MINUTES, crowdAt, dayPeak, daySeries, phonesAt, program, timeLabel } from "./history.js";
import { toMeters } from "./heat.js";

const points = [
  { id: "a", kind: "stage", lat: 43.9628, lon: 28.643 },
  { id: "b", kind: "stage", lat: 43.9646, lon: 28.6463 },
  { id: "c", kind: "bar", lat: 43.9641, lon: 28.646 },
  { id: "d", kind: "food", lat: 43.9654, lon: 28.6426 },
  { id: "e", kind: "entrance", lat: 43.9667, lon: 28.641 },
];
const origin = points[0];
const area = { minX: -150, maxX: 500, minY: -300, maxY: 250 };

test("same inputs give the same output", () => {
  assert.deepEqual(daySeries(points, 1), daySeries(points, 1));
  assert.deepEqual(program(points, 2), program(points, 2));
  assert.deepEqual(phonesAt(points, 0, 300, area, origin), phonesAt(points, 0, 300, area, origin));
});

test("daySeries has one entry per step", () => {
  assert.equal(daySeries(points, 0).length, DAY_MINUTES / STEP_MINUTES);
});

test("daySeries include filters by point", () => {
  const bars = daySeries(points, 0, (point) => point.kind === "bar");
  assert.ok(bars.every(({ phones }, n) => phones <= daySeries(points, 0)[n].phones));
});

test("peak is between 21:00 and 02:00", () => {
  for (const day of [0, 1, 2]) {
    const { minute } = dayPeak(points, day);
    assert.ok(minute >= 5 * 60 && minute <= 10 * 60, timeLabel(minute));
  }
});

test("a stage is busier during its set than an hour before", () => {
  const set = program(points, 1).find((s) => s.pointId === "a");
  const during = crowdAt(points, 1, set.start + 30).byPoint.get("a");
  assert.ok(during > crowdAt(points, 1, set.start - 60).byPoint.get("a"));
});

test("phonesAt returns every phone inside the area", () => {
  const phones = phonesAt(points, 2, 420, area, origin);
  assert.equal(phones.length, crowdAt(points, 2, 420).total);
  for (const phone of phones) {
    const { x, y } = toMeters(phone, origin);
    assert.ok(x >= area.minX - 1e-6 && x <= area.maxX + 1e-6 && y >= area.minY - 1e-6 && y <= area.maxY + 1e-6);
  }
});

test("no points means everyone wanders", () => {
  assert.equal(crowdAt([], 0, 300).byPoint.size, 0);
  assert.equal(phonesAt([], 0, 300, area, origin).length, crowdAt([], 0, 300).total);
});

test("timeLabel wraps past midnight", () => {
  assert.deepEqual([0, 465, 495, 705].map(timeLabel), ["16:00", "23:45", "00:15", "03:45"]);
});
