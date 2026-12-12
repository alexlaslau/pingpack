import { test } from "node:test";
import assert from "node:assert/strict";
import { solveAffine, apply } from "./overlay.js";

test("gaseste rotirea, scara si mutarea din 3 puncte", () => {
  const truth = { a: 0, b: 2, c: -2, d: 0, e: 100, f: 50 }; // rotit 90°, scara 2
  const pairs = [{ u: 0, v: 0 }, { u: 10, v: 0 }, { u: 0, v: 10 }].map((p) => ({ ...p, ...apply(truth, p) }));
  const found = solveAffine(pairs);
  const point = apply(found, { u: 7, v: 3 });
  const expected = apply(truth, { u: 7, v: 3 });
  assert.ok(Math.abs(point.x - expected.x) < 1e-9 && Math.abs(point.y - expected.y) < 1e-9);
});

test("trei puncte pe aceeasi linie nu dau o potrivire", () => {
  assert.equal(solveAffine([{ u: 0, v: 0, x: 0, y: 0 }, { u: 1, v: 1, x: 1, y: 1 }, { u: 2, v: 2, x: 2, y: 2 }]), null);
});
