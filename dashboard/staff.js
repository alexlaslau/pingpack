import { project } from "./festival.js";
import { STAFF_ZONES, zoneAt, neededAgents, recommendMoves } from "./staffing.js";
import { describeMove } from "./move-text.js";
import { startStaffSimulator, sendOrder, onAck } from "./staff-simulator.js";

const ROLES = ["guard", "medic", "cleaning"];
const AGENT_SHAPES = {
  guard: '<rect x="-7" y="-7" width="14" height="14"/>',
  medic: '<circle r="8"/>',
  cleaning: '<path d="M0 -9 L8 6 H-8 Z"/>',
};
const ORDER_STATUSES = ["trimis", "livrat", "confirmat"];
const RECOMMEND_EVERY_MS = 3000;
const REJECTION_MS = 120000;
const SHOWN_ORDERS = 6;
const WALKING_METERS_PER_MINUTE = 75;

const layer = document.querySelector("#staff-layer");
const intro = document.querySelector("#staff-intro");
const normInputs = document.querySelector("#staff-norms");
const tableBody = document.querySelector("#staff-table tbody");
const moveList = document.querySelector("#move-list");
const moveEmpty = document.querySelector("#move-empty");
const orderList = document.querySelector("#order-list");
const moveTemplate = document.querySelector("#move-template");
const orderTemplate = document.querySelector("#order-template");

const zoneByPerson = new Map();
const orders = new Map();
const rejectedUntil = new Map();
let staff = [];
let shownMoves = "";
let stopStaff = () => {};

export function trackCrowd({ id, lat, lon }) {
  const point = project(lat, lon);
  const zone = point && zoneAt(point.x, point.y);
  if (zone) zoneByPerson.set(id, zone.name);
  else zoneByPerson.delete(id);
}

function readNorms() {
  return Object.fromEntries(ROLES.map((role) => [role, Math.max(1, normInputs.elements[role].valueAsNumber || 1)]));
}

function crowdByZone() {
  const crowd = {};
  for (const zone of zoneByPerson.values()) crowd[zone] = (crowd[zone] ?? 0) + 1;
  return crowd;
}

function plannedStaff() {
  const pendingZone = new Map(
    [...orders.values()].filter(({ status }) => status !== "confirmat").map(({ order }) => [order.agentId, order.to]),
  );
  return staff.map(({ id, role, zone, x, y, state }) => ({
    id,
    role,
    x,
    y,
    zone: pendingZone.get(id) ?? zone,
    free: state === "liber" && !pendingZone.has(id),
  }));
}

function showStaff(roster) {
  staff = roster;
  layer.innerHTML = roster
    .map(({ role, state, x, y }) =>
      `<g class="agent ${role}" data-state="${state}" transform="translate(${x} ${y})">${AGENT_SHAPES[role]}</g>`)
    .join("");
}

function renderTable(crowd, planned, norms) {
  tableBody.replaceChildren(
    ...STAFF_ZONES.map(({ name }) => {
      const row = document.createElement("tr");
      const header = document.createElement("th");
      header.scope = "row";
      header.textContent = name;
      row.append(header);
      row.insertCell().textContent = crowd[name] ?? 0;
      for (const role of ROLES) {
        const assigned = planned.filter((agent) => agent.role === role && agent.zone === name).length;
        const needed = neededAgents(crowd[name] ?? 0, norms[role]);
        const cell = row.insertCell();
        cell.textContent = `${assigned}/${needed}`;
        cell.classList.toggle("deficit", assigned < needed);
      }
      return row;
    }),
  );
}

function renderMoves(moves) {
  const signature = moves.map((move) => `${move.key}:${move.agents}:${move.crowd}`).join("|");
  if (signature === shownMoves) return;
  shownMoves = signature;
  moveList.replaceChildren(
    ...moves.map((move, index) => {
      const item = moveTemplate.content.firstElementChild.cloneNode(true);
      const text = item.querySelector(".move-text");
      text.id = `move-${index}`;
      text.textContent = describeMove(move);
      const minutes = Math.ceil(move.meters / WALKING_METERS_PER_MINUTE);
      item.querySelector(".move-meta").textContent =
        `${move.agents.join(", ")} · cel mai departe: ${Math.round(move.meters)} m, ~${minutes} min pe jos`;
      for (const button of item.querySelectorAll("button")) {
        button.setAttribute("aria-describedby", text.id);
        button.addEventListener("click", () => (button.value === "approve" ? approve(move) : reject(move)));
      }
      return item;
    }),
  );
  moveEmpty.hidden = moves.length > 0;
}

function renderOrders() {
  orderList.replaceChildren(
    ...[...orders.values()].slice(-SHOWN_ORDERS).reverse().map(({ order, status }) => {
      const item = orderTemplate.content.firstElementChild.cloneNode(true);
      item.querySelector(".order-route").textContent = `${order.agentId}: ${order.from} → ${order.to}`;
      const reached = ORDER_STATUSES.indexOf(status);
      item.querySelectorAll(".order-steps li").forEach((stepItem, index) => {
        stepItem.classList.toggle("reached", index <= reached);
        if (index === reached) stepItem.setAttribute("aria-current", "step");
      });
      return item;
    }),
  );
}

function refresh() {
  const crowd = crowdByZone();
  const planned = plannedStaff();
  const norms = readNorms();
  const now = Date.now();
  renderTable(crowd, planned, norms);
  renderMoves(
    recommendMoves({ crowdByZone: crowd, staff: planned, norms })
      .filter(({ key }) => !(rejectedUntil.get(key) > now)),
  );
}

function approve(move) {
  for (const agentId of move.agents) {
    const order = { orderId: crypto.randomUUID(), agentId, role: move.role, from: move.from, to: move.to };
    orders.set(order.orderId, { order, status: "trimis" });
    sendOrder(order);
  }
  renderOrders();
  refresh();
  document.querySelector("#orders-title").focus();
}

function reject(move) {
  rejectedUntil.set(move.key, Date.now() + REJECTION_MS);
  refresh();
}

onAck(({ orderId, status }) => {
  const entry = orders.get(orderId);
  if (!entry || ORDER_STATUSES.indexOf(status) <= ORDER_STATUSES.indexOf(entry.status)) return;
  entry.status = status;
  renderOrders();
  refresh();
});

document.querySelector("#source").addEventListener("change", (event) => {
  stopStaff();
  zoneByPerson.clear();
  orders.clear();
  rejectedUntil.clear();
  showStaff([]);
  renderOrders();
  const simulated = event.target.value === "simulator";
  intro.hidden = simulated;
  if (simulated) stopStaff = startStaffSimulator(showStaff);
  refresh();
});

normInputs.addEventListener("input", refresh);
setInterval(refresh, RECOMMEND_EVERY_MS);
refresh();
