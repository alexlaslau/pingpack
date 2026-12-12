import { project } from "./festival.js";

const markerLayer = document.querySelector("#sos-markers");
const alertList = document.querySelector("#alert-list");
const alertTemplate = document.querySelector("#alert-template");
const markerTemplate = document.querySelector("#sos-marker-template");
const seenMessageIds = new Set();

export function raiseAlert({ msgId, id, path, lat, lon, ts }) {
  if (seenMessageIds.has(msgId)) return;
  seenMessageIds.add(msgId);
  const entry = alertTemplate.content.firstElementChild.cloneNode(true);
  entry.querySelector(".alert-id").textContent = id;
  entry.querySelector("time").textContent = new Date(ts * 1000).toLocaleTimeString("ro-RO");
  entry.querySelector(".alert-path").textContent = path.join(" → ");
  alertList.prepend(entry);
  const point = project(lat, lon);
  if (!point) return;
  const marker = markerTemplate.content.querySelector("g").cloneNode(true);
  marker.setAttribute("transform", `translate(${point.x} ${point.y})`);
  marker.querySelector("text").textContent = id;
  markerLayer.append(marker);
}

export function clearAlerts() {
  seenMessageIds.clear();
  markerLayer.replaceChildren();
  alertList.replaceChildren();
}
