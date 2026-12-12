import { test } from "node:test";
import assert from "node:assert/strict";
import { People, buildCells, toMeters, fromMeters, K_ANONYMITY, CELL_METERS, levelOf } from "./heat.js";

const origin = { lat: 43.9668, lon: 28.639 };

test("o pozitie mai veche nu o inlocuieste pe cea noua", () => {
  const people = new People();
  people.update({ id: "A", lat: 1, lon: 1, ts: 10 });
  people.update({ id: "A", lat: 2, lon: 2, ts: 5 });
  assert.equal(people.byId.get("A").lat, 1);
});

test("metrii se intorc in coordonate", () => {
  const point = { lat: 43.9655, lon: 28.6431 };
  const back = fromMeters(toMeters(point, origin), origin);
  assert.ok(Math.abs(back.lat - point.lat) < 1e-9 && Math.abs(back.lon - point.lon) < 1e-9);
});

test("celulele cu putine telefoane raman ascunse, densitatea tine cont de esantionare", () => {
  const spot = fromMeters({ x: CELL_METERS * 3.5, y: CELL_METERS * 2.5 }, origin);
  const crowd = Array.from({ length: K_ANONYMITY }, () => spot);
  assert.equal(buildCells(crowd.slice(1), origin, 10).length, 0);
  const [cell] = buildCells(crowd, origin, 10);
  assert.equal(cell.phones, K_ANONYMITY);
  assert.equal(cell.density, (K_ANONYMITY * 10) / CELL_METERS ** 2);
  assert.equal(levelOf(5.2).label, "Pericol");
});

test("celule mai mici la zoom: aceeasi multime, densitate mai mare, pragul K ramane", () => {
  const spot = fromMeters({ x: 2, y: 2 }, origin);
  const crowd = Array.from({ length: K_ANONYMITY }, () => spot);
  const [small] = buildCells(crowd, origin, 10, 5);
  assert.equal(small.size, 5);
  assert.equal(small.density, (K_ANONYMITY * 10) / 25);
  assert.equal(buildCells(crowd.slice(1), origin, 10, 5).length, 0);
});
