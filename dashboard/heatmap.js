import { MAP_WIDTH, project } from "./festival.js";
import { densityColor, densityOf, formatDensity, K_ANONYMITY } from "./crowd.js";

const CELL_SIZE = 40;
const COLUMNS = MAP_WIDTH / CELL_SIZE;

const layer = document.querySelector("#heatmap");
const cellByPerson = new Map();
let renderScheduled = false;

function render() {
  renderScheduled = false;
  const peopleByCell = new Map();
  for (const cell of cellByPerson.values()) peopleByCell.set(cell, (peopleByCell.get(cell) ?? 0) + 1);
  let markup = "";
  for (const [cell, people] of peopleByCell) {
    if (people < K_ANONYMITY) continue;
    const x = (cell % COLUMNS) * CELL_SIZE;
    const y = Math.floor(cell / COLUMNS) * CELL_SIZE;
    const density = densityOf(people, CELL_SIZE * CELL_SIZE);
    markup += `<rect class="cell" x="${x}" y="${y}" width="${CELL_SIZE}" height="${CELL_SIZE}" style="fill: ${densityColor(density)}"/>`;
    markup += `<text class="cell-count" x="${x + CELL_SIZE / 2}" y="${y + CELL_SIZE / 2}">${formatDensity(density)}</text>`;
  }
  layer.innerHTML = markup;
}

function scheduleRender() {
  if (renderScheduled) return;
  renderScheduled = true;
  requestAnimationFrame(render);
}

export function placePerson({ id, lat, lon }) {
  const point = project(lat, lon);
  if (point) cellByPerson.set(id, Math.floor(point.y / CELL_SIZE) * COLUMNS + Math.floor(point.x / CELL_SIZE));
  else cellByPerson.delete(id);
  scheduleRender();
}

export function clearHeatmap() {
  cellByPerson.clear();
  scheduleRender();
}
