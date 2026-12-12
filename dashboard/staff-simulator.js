import { STAFF_ZONES } from "./staffing.js";

const ROSTER = [
  { role: "guard", prefix: "P", size: 24 },
  { role: "medic", prefix: "M", size: 6 },
  { role: "cleaning", prefix: "C", size: 12 },
];
const TICK_MS = 250;
const WALKING_PIXELS_PER_SECOND = 8;
const DELIVERY_SECONDS = { min: 1, max: 3 };
const CONFIRMATION_SECONDS = { min: 3, max: 8 };
const LOCAL_MISSION_EVERY_SECONDS = 240;
const LOCAL_MISSION_SECONDS = { min: 20, max: 60 };

let staff = [];
let handleAck = () => {};
const pendingTimers = new Set();

function randomBetween({ min, max }) {
  return min + Math.random() * (max - min);
}

function spotIn(zoneName) {
  const { x, y, width, height } = STAFF_ZONES.find((zone) => zone.name === zoneName);
  return { x: x + Math.random() * width, y: y + Math.random() * height };
}

function later(delaySeconds, action) {
  const timer = setTimeout(() => {
    pendingTimers.delete(timer);
    action();
  }, randomBetween(delaySeconds) * 1000);
  pendingTimers.add(timer);
}

function step(agent, elapsedSeconds) {
  if (agent.target) {
    const dx = agent.target.x - agent.x;
    const dy = agent.target.y - agent.y;
    const distance = Math.hypot(dx, dy);
    const stride = WALKING_PIXELS_PER_SECOND * elapsedSeconds;
    if (distance <= stride) {
      Object.assign(agent, agent.target);
      agent.target = null;
    } else {
      agent.x += (dx / distance) * stride;
      agent.y += (dy / distance) * stride;
    }
  } else if (agent.missionSeconds > 0) {
    agent.missionSeconds -= elapsedSeconds;
  } else if (Math.random() < elapsedSeconds / LOCAL_MISSION_EVERY_SECONDS) {
    agent.missionSeconds = randomBetween(LOCAL_MISSION_SECONDS);
  }
  agent.state = agent.target || agent.missionSeconds > 0 ? "în misiune" : "liber";
}

export function onAck(handler) {
  handleAck = handler;
}

export function sendOrder({ orderId, agentId, to }) {
  later(DELIVERY_SECONDS, () => {
    handleAck({ orderId, status: "livrat" });
    later(CONFIRMATION_SECONDS, () => {
      const agent = staff.find(({ id }) => id === agentId);
      agent.zone = to;
      agent.target = spotIn(to);
      agent.missionSeconds = 0;
      agent.state = "în misiune";
      handleAck({ orderId, status: "confirmat" });
    });
  });
}

export function startStaffSimulator(showStaff) {
  staff = ROSTER.flatMap(({ role, prefix, size }) =>
    Array.from({ length: size }, (_, index) => {
      const zone = STAFF_ZONES[index % STAFF_ZONES.length].name;
      return {
        id: `${prefix}${String(index + 1).padStart(2, "0")}`,
        role,
        zone,
        ...spotIn(zone),
        target: null,
        missionSeconds: 0,
        state: "liber",
      };
    }),
  );
  let lastTick = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    const elapsedSeconds = (now - lastTick) / 1000;
    lastTick = now;
    staff.forEach((agent) => step(agent, elapsedSeconds));
    showStaff(staff);
  }, TICK_MS);
  return () => {
    clearInterval(timer);
    pendingTimers.forEach(clearTimeout);
    pendingTimers.clear();
    staff = [];
  };
}
