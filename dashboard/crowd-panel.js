import { NAMED_ZONES, project } from "./festival.js";
import {
  assessCrowd,
  densityColor,
  densityOf,
  describeCrowdRisk,
  formatDensity,
  zoneAt,
  COMFORTABLE_DENSITY,
  CRUSH_DENSITY,
  HISTORY_SECONDS,
  K_ANONYMITY,
  RISKY_DENSITY,
} from "./crowd.js";

const SAMPLE_INTERVAL_MS = 5000;

const riskList = document.querySelector("#crowd-risk-list");
const zoneRows = document.querySelector("#zone-rows");
const zoneByPerson = new Map();
const historyByZone = new Map();

document.querySelector("#density-legend").innerHTML = [
  [0, `0–${COMFORTABLE_DENSITY} liber`],
  [COMFORTABLE_DENSITY, `${COMFORTABLE_DENSITY}–${RISKY_DENSITY} aglomerat`],
  [RISKY_DENSITY, `${RISKY_DENSITY}–${CRUSH_DENSITY} risc`],
  [CRUSH_DENSITY, `${CRUSH_DENSITY}+ pericol`],
]
  .map(([density, label]) => `<li><span class="swatch" style="--swatch: ${densityColor(density)}"></span>${label}</li>`)
  .join("");

export function trackPerson({ id, lat, lon }) {
  const point = project(lat, lon);
  const zone = point && zoneAt(point);
  if (zone) zoneByPerson.set(id, zone);
  else zoneByPerson.delete(id);
}

function densityCell(density) {
  return `<td><span class="swatch" style="--swatch: ${densityColor(density)}"></span>${formatDensity(density)}</td>`;
}

function sample() {
  const t = Date.now() / 1000;
  const phonesByZone = new Map();
  for (const zone of zoneByPerson.values()) phonesByZone.set(zone, (phonesByZone.get(zone) ?? 0) + 1);
  let rows = "";
  let risks = "";
  for (const zone of NAMED_ZONES) {
    const phones = phonesByZone.get(zone) ?? 0;
    const history = (historyByZone.get(zone) ?? []).filter((entry) => t - entry.t <= HISTORY_SECONDS);
    history.push({ t, density: densityOf(phones, zone.width * zone.height) });
    historyByZone.set(zone, history);
    if (phones < K_ANONYMITY) {
      rows += `<tr><th scope="row">${zone.name}</th><td colspan="2" class="hidden-count">sub ${K_ANONYMITY} telefoane</td></tr>`;
      continue;
    }
    const insight = assessCrowd(zone.name, history);
    rows += `<tr><th scope="row">${zone.name}</th>${densityCell(insight.density)}${densityCell(insight.forecastDensity)}</tr>`;
    if (insight.atRisk) risks += `<li class="crowd-risk"><strong>${zone.name}</strong><p>${describeCrowdRisk(insight)}</p></li>`;
  }
  zoneRows.innerHTML = rows;
  riskList.innerHTML = risks || `<li class="crowd-calm">Nicio zonă nu se apropie de pragul de pericol.</li>`;
}

export function clearCrowd() {
  zoneByPerson.clear();
  historyByZone.clear();
  sample();
}

setInterval(sample, SAMPLE_INTERVAL_MS);
