import { test } from "node:test";
import assert from "node:assert/strict";
import { alertAction, alertText, densityAt, recurringAlerts } from "./alerts.js";

const bar = { id: "b", name: "Bar X", kind: "bar" };
const wc = { id: "w", name: "WC Y", kind: "wc" };
const area = Math.PI * 12 * 12;
const phonesFor = (density) => Math.ceil((density * area) / 10);
// 3 zile × 8 intervale; barul trece în Risc la intervalul 4 în zilele 0 și 2 și doar în Aglomerat în ziua 1
const grid = [4.5, 3, 4.5].map((top) =>
  Array.from({ length: 8 }, (_, n) => new Map([["b", n >= 4 && n < 6 ? phonesFor(top) : 0], ["w", 0]])),
);

test("density uses the place radius and sampling", () => {
  assert.ok(Math.abs(densityAt(bar, 10, 10) - 100 / area) < 1e-9);
});

test("finds a pattern repeated on enough days, at the same time", () => {
  const [alert, ...rest] = recurringAlerts(grid, [bar, wc], { level: 2, minDays: 2 });
  assert.equal(rest.length, 0);
  assert.deepEqual(alert.days, [0, 2]);
  assert.equal(alert.start, 60);
  assert.equal(alert.end, 90);
  assert.equal(alert.level, "Risc");
  assert.match(alertText(alert, 3), /Bar X trece în Risc în 2 din 3 seri la ~17:00/);
  assert.match(alertAction(alert), /^Pregătește .* de la 16:30/);
});

test("min days and threshold filter the patterns", () => {
  assert.equal(recurringAlerts(grid, [bar], { level: 2, minDays: 3 }).length, 0);
  assert.deepEqual(recurringAlerts(grid, [bar], { level: 1, minDays: 3 })[0].days, [0, 1, 2]);
  assert.equal(recurringAlerts(grid, [bar], { level: 3, minDays: 1 }).length, 0);
});
