import { project, unproject, METERS_PER_PIXEL } from "./festival.js";
import { estimateQueues, describeQueues, formatWait } from "./queues.js";

const STORAGE_KEY = "pingpack.queues";
const ESTIMATE_INTERVAL_MS = 2000;
const KEYBOARD_STEP = 5;
const DRAG_THRESHOLD = 4;
const FAST_KEYBOARD_STEP = 25;
const BUSY_MINUTES = 5;
const PACKED_MINUTES = 10;
const MAP_CENTER = { x: 500, y: 420 };
const PEOPLE = { one: "om", few: "oameni", other: "de oameni" };
const pluralRules = new Intl.PluralRules("ro");
const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const DEFAULT_SETUP = {
  samplingFactor: 3,
  points: [
    { id: "bar-vest", kind: "bar", name: "Bar Vest", ...unproject(230, 535), radiusMeters: 15, perMinute: 8 },
    { id: "bar-central", kind: "bar", name: "Bar Central", ...unproject(600, 365), radiusMeters: 15, perMinute: 16 },
    { id: "wc-sud", kind: "wc", name: "WC Sud", ...unproject(745, 665), radiusMeters: 15, perMinute: 12 },
  ],
};

const map = document.querySelector("#map");
const markerLayer = document.querySelector("#service-points");
const list = document.querySelector("#queue-list");
const summary = document.querySelector("#queue-summary");
const form = document.querySelector("#point-form");
const addButton = document.querySelector("#add-point");
const sampling = document.querySelector("#sampling");
const placingStatus = document.querySelector("#placing-status");
const markerTemplate = document.querySelector("#service-point-template");
const itemTemplate = document.querySelector("#queue-item-template");

function loadSetup() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (Array.isArray(saved?.points) && saved.samplingFactor >= 1) return saved;
  } catch {}
  return structuredClone(DEFAULT_SETUP);
}

export const queueSetup = loadSetup();
const positions = new Map();
let queues = [];
let editingId = null;
let placing = false;
let drag = null;

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(queueSetup));
}

function pointById(id) {
  return queueSetup.points.find((point) => point.id === id);
}

function waitLevel(minutes) {
  if (minutes >= PACKED_MINUTES) return "packed";
  return minutes >= BUSY_MINUTES ? "busy" : "free";
}

function placeMarker(marker, point) {
  const { x, y } = project(point.lat, point.lon);
  marker.setAttribute("transform", `translate(${x} ${y})`);
}

function render() {
  markerLayer.replaceChildren(
    ...queueSetup.points.map((point) => {
      const marker = markerTemplate.content.querySelector("g").cloneNode(true);
      marker.dataset.id = point.id;
      marker.classList.toggle("selected", point.id === editingId);
      marker.querySelector(".catchment").setAttribute("r", point.radiusMeters / METERS_PER_PIXEL);
      marker.querySelector(".point-name").textContent = point.name;
      placeMarker(marker, point);
      return marker;
    }),
  );
  list.replaceChildren(
    ...queueSetup.points.map((point) => {
      const item = itemTemplate.content.firstElementChild.cloneNode(true);
      item.dataset.id = point.id;
      item.querySelector(".queue-name").textContent = point.name;
      return item;
    }),
  );
  showWaits();
}

function showWaits() {
  summary.textContent = queueSetup.points.length
    ? describeQueues(queues)
    : "Niciun punct de serviciu. Adaugă unul ca să vezi cozile.";
  for (const { id, name, people, waitMinutes } of queues) {
    const wait = formatWait(waitMinutes);
    const level = waitLevel(waitMinutes);
    const marker = markerLayer.querySelector(`[data-id="${id}"]`);
    const item = list.querySelector(`[data-id="${id}"]`);
    marker.dataset.level = level;
    marker.querySelector(".point-wait").textContent = wait;
    marker.setAttribute("aria-label", `${name}, ${wait}`);
    item.dataset.level = level;
    item.querySelector(".queue-wait").textContent = `${wait} · ${Math.round(people)} ${PEOPLE[pluralRules.select(Math.round(people))]}`;
  }
}

function estimate() {
  queues = estimateQueues(queueSetup.points, [...positions.values()], queueSetup.samplingFactor, queues);
  showWaits();
}

function setPlacing(active) {
  placing = active;
  map.classList.toggle("placing", active);
  placingStatus.textContent = active ? "Click pe hartă unde vrei punctul. Esc anulează." : "";
}

function openForm(id) {
  const point = pointById(id);
  editingId = id;
  setPlacing(false);
  for (const field of ["name", "kind", "radiusMeters", "perMinute"]) form.elements[field].value = point[field];
  form.hidden = false;
  render();
  form.elements.name.focus();
}

function closeForm() {
  const id = editingId;
  editingId = null;
  setPlacing(false);
  form.hidden = true;
  render();
  (list.querySelector(`[data-id="${id}"] button`) ?? addButton).focus();
}

function addPoint({ x, y }) {
  const point = { id: crypto.randomUUID(), kind: "bar", name: "Punct nou", ...unproject(x, y), radiusMeters: 15, perMinute: 10 };
  queueSetup.points.push(point);
  save();
  openForm(point.id);
}

function movePoint(point, { x, y }) {
  Object.assign(point, unproject(x, y));
  placeMarker(markerLayer.querySelector(`[data-id="${point.id}"]`), point);
}

function mapPoint(event) {
  return new DOMPoint(event.clientX, event.clientY).matrixTransform(map.getScreenCTM().inverse());
}

map.addEventListener("click", (event) => {
  if (event.target.closest(".service-point")) return;
  if (!placing) return addPoint(mapPoint(event));
  movePoint(pointById(editingId), mapPoint(event));
  save();
  setPlacing(false);
  form.elements.name.focus();
});

markerLayer.addEventListener("pointerdown", (event) => {
  const marker = event.target.closest(".service-point");
  if (!marker) return;
  marker.setPointerCapture(event.pointerId);
  drag = { point: pointById(marker.dataset.id), start: mapPoint(event), moved: false };
});

markerLayer.addEventListener("pointermove", (event) => {
  if (!drag) return;
  const position = mapPoint(event);
  drag.moved ||= Math.hypot(position.x - drag.start.x, position.y - drag.start.y) > DRAG_THRESHOLD;
  if (drag.moved) movePoint(drag.point, position);
});

markerLayer.addEventListener("pointerup", () => {
  if (!drag) return;
  if (drag.moved) save();
  else openForm(drag.point.id);
  drag = null;
});

markerLayer.addEventListener("keydown", (event) => {
  const marker = event.target.closest(".service-point");
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    return openForm(marker.dataset.id);
  }
  const direction = ARROWS[event.key];
  if (!direction) return;
  event.preventDefault();
  const point = pointById(marker.dataset.id);
  const step = event.shiftKey ? FAST_KEYBOARD_STEP : KEYBOARD_STEP;
  const { x, y } = project(point.lat, point.lon);
  movePoint(point, { x: x + direction[0] * step, y: y + direction[1] * step });
  save();
});

list.addEventListener("click", (event) => {
  const item = event.target.closest(".queue");
  if (item) openForm(item.dataset.id);
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const fields = form.elements;
  Object.assign(pointById(editingId), {
    name: fields.name.value.trim() || "Punct fără nume",
    kind: fields.kind.value,
    radiusMeters: fields.radiusMeters.valueAsNumber,
    perMinute: fields.perMinute.valueAsNumber,
  });
  save();
  estimate();
  closeForm();
});

form.addEventListener("click", (event) => {
  const action = event.target.dataset.action;
  if (action === "close") closeForm();
  if (action === "move") setPlacing(true);
  if (action === "delete") {
    queueSetup.points = queueSetup.points.filter((point) => point.id !== editingId);
    queues = queues.filter((queue) => queue.id !== editingId);
    save();
    closeForm();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || editingId === null) return;
  if (placing) setPlacing(false);
  else closeForm();
});

addButton.addEventListener("click", () => addPoint(MAP_CENTER));

sampling.value = queueSetup.samplingFactor;
sampling.addEventListener("change", () => {
  if (!sampling.checkValidity()) return;
  queueSetup.samplingFactor = sampling.valueAsNumber;
  save();
});

export function trackPosition({ id, lat, lon }) {
  positions.set(id, { lat, lon });
}

export function clearQueues() {
  positions.clear();
  queues = [];
  estimate();
}

render();
estimate();
setInterval(estimate, ESTIMATE_INTERVAL_MS);
