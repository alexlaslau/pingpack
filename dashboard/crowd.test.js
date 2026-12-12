import { test } from "node:test";
import assert from "node:assert/strict";
import { assessCrowd, densityColor, describeCrowdRisk, densityOf, zoneAt } from "./crowd.js";

const rising = Array.from({ length: 13 }, (_, index) => ({ t: index * 10, density: 2 + index * 0.1 }));

test("prognoza urmează trendul liniar pe 5 minute", () => {
  const insight = assessCrowd("Fața scenei principale", rising);
  assert.equal(insight.density, 3.2);
  assert.ok(Math.abs(insight.forecastDensity - 6.2) < 1e-9);
  assert.ok(Math.abs(insight.secondsToCrush - 180) < 1e-9);
  assert.equal(insight.atRisk, true);
});

test("densitatea constantă nu dă alertă", () => {
  const flat = rising.map(({ t }) => ({ t, density: 3 }));
  const insight = assessCrowd("Food court", flat);
  assert.equal(insight.forecastDensity, 3);
  assert.equal(insight.secondsToCrush, null);
  assert.equal(insight.atRisk, false);
});

test("fără trend sub un minut de istoric", () => {
  const insight = assessCrowd("Scena 2", rising.slice(0, 4));
  assert.equal(insight.forecastDensity, insight.density);
});

test("peste prag acum înseamnă alertă imediată, chiar dacă scade", () => {
  const falling = rising.map(({ t, density }) => ({ t, density: 9 - density }));
  const insight = assessCrowd("Scena 2", falling);
  assert.equal(insight.secondsToCrush, 0);
  assert.equal(insight.atRisk, true);
  assert.match(describeCrowdRisk(insight), /peste pragul de pericol/);
});

test("textul conține cifrele de acum, prognoza și timpul", () => {
  assert.equal(
    describeCrowdRisk(assessCrowd("Fața scenei principale", rising)),
    "3,2 pers/m² acum, 6,2 estimat peste 5 min. Atinge pragul de pericol (5 pers/m²) în aproximativ 3 min. Redirecționați fluxul spre alte zone.",
  );
});

test("scala de culoare are capetele fixe și amestecă între praguri", () => {
  assert.equal(densityColor(0), "oklch(0.87 0.15 145)");
  assert.equal(densityColor(20), "oklch(0.36 0.13 22)");
  assert.match(densityColor(4.5), /^color-mix\(in oklch, oklch\(0.56 0.2 27\) 50%, oklch\(0.7 0.17 50\)\)$/);
});

test("zonele și densitatea pe m²", () => {
  assert.equal(zoneAt({ x: 500, y: 150 }).name, "Fața scenei principale");
  assert.equal(zoneAt({ x: 500, y: 600 }), undefined);
  assert.ok(Math.abs(densityOf(10, 10_000) - 1000 / 6320.9) < 1e-3);
});
