import { placePerson, clearHeatmap } from "./heatmap.js";
import { raiseAlert, clearAlerts } from "./alerts.js";
import { connectLive } from "./live.js";
import { startSimulator } from "./simulator.js";
import { trackPerson, clearCrowd } from "./crowd-panel.js";
import { queueSetup, trackPosition, clearQueues } from "./queue-panel.js";
import { trackCrowd } from "./staff.js";

const status = document.querySelector("#status");

function showStatus(state) {
  status.dataset.state = state;
  status.textContent = state;
}

function receive(message) {
  if (message.type === "pos") {
    placePerson(message);
    trackPerson(message);
    trackPosition(message);
    trackCrowd(message);
  }
  if (message.type === "sos") raiseAlert(message);
}

let stopSource = connectLive(receive, showStatus);

document.querySelector("#source").addEventListener("change", (event) => {
  stopSource();
  clearHeatmap();
  clearAlerts();
  clearCrowd();
  clearQueues();
  if (event.target.value === "live") {
    showStatus("deconectat");
    stopSource = connectLive(receive, showStatus);
  } else {
    showStatus("simulator");
    stopSource = startSimulator(receive, queueSetup);
  }
});

if (new URLSearchParams(location.search).has("test")) {
  const { testMessages } = await import("./test-data.js");
  testMessages.forEach(receive);
}
