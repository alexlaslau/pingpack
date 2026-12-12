import { test } from "node:test";
import assert from "node:assert/strict";
import { distanceMeters, estimateQueues, describeQueues } from "./queues.js";

const bar = { id: "bar", kind: "bar", name: "Bar Vest", lat: 44.43, lon: 26.1, radiusMeters: 10, perMinute: 6 };
const metersPerDegreeLat = 111320;

function around(point, meters, count) {
  return Array.from({ length: count }, (_, index) => ({
    lat: point.lat + (meters / metersPerDegreeLat) * Math.cos(index),
    lon: point.lon + (meters / (metersPerDegreeLat * Math.cos((point.lat * Math.PI) / 180))) * Math.sin(index),
  }));
}

test("distanța pe hartă e în metri", () => {
  assert.ok(Math.abs(distanceMeters(bar, around(bar, 50, 1)[0]) - 50) < 0.5);
});

test("coada = telefoanele din rază minus trecătorii, scalată cu eșantionarea", () => {
  const queuing = around(bar, 5, 9);
  const passingBy = around(bar, 15, 6);
  const [queue] = estimateQueues([bar], [...queuing, ...passingBy], 3);
  assert.equal(queue.people, (9 - 6 / 3) * 3);
  assert.equal(queue.waitMinutes, 21 / 6);
});

test("fondul nu face coada negativă", () => {
  const [queue] = estimateQueues([bar], around(bar, 15, 30), 3);
  assert.equal(queue.people, 0);
});

test("valorile se netezesc în timp", () => {
  const previous = [{ id: "bar", people: 0 }];
  const [queue] = estimateQueues([bar], around(bar, 5, 10), 1, previous);
  assert.ok(queue.people > 0 && queue.people < 10);
});

test("textul recomandă cel mai liber punct pe tip", () => {
  const text = describeQueues([
    { kind: "bar", name: "Bar Vest", waitMinutes: 2.2 },
    { kind: "bar", name: "Bar Central", waitMinutes: 9 },
    { kind: "wc", name: "WC Sud", waitMinutes: 0.4 },
  ]);
  assert.equal(text, "Cel mai liber bar: Bar Vest, ~2 min\nSingurul WC: WC Sud, fără coadă");
});
