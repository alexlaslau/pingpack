import { NAMED_ZONES, project, unproject, METERS_PER_PIXEL } from "./festival.js";

const CROWD_SIZE = 1000;
const TICK_MS = 250;
const REPORT_INTERVAL_SECONDS = 5;
const WALKING_PIXELS_PER_SECOND = { min: 1.25, max: 2 };
const SOS_INTERVAL_SECONDS = { min: 20, max: 50 };
const MAX_RELAYS = 3;
const JUMP_TIMES = 5;
const GATEWAY = "MAC";
const SERVICE_VISIT_CHANCE = 0.12;
const RUSH_CYCLE_SECONDS = 360;
const RUSH_SWING = 0.7;
const PATIENCE_MINUTES = { min: 4, max: 15 };
const QUEUE_SPREAD = 0.7;

const ZONES = [
  { weight: 22, restSeconds: 600, x: 390, y: 130, width: 220, height: 70 },
  { weight: 18, restSeconds: 420, x: 300, y: 200, width: 400, height: 95 },
  { weight: 15, restSeconds: 420, x: 765, y: 305, width: 100, height: 170 },
  { weight: 12, restSeconds: 120, x: 125, y: 400, width: 190, height: 95 },
  { weight: 14, restSeconds: 300, x: 60, y: 640, width: 310, height: 150 },
  { weight: 8, restSeconds: 45, x: 705, y: 645, width: 80, height: 40 },
  { weight: 3, restSeconds: 90, x: 565, y: 465, width: 60, height: 50 },
  { weight: 4, restSeconds: 30, x: 470, y: 770, width: 60, height: 35 },
  { weight: 4, restSeconds: 30, x: 30, y: 405, width: 45, height: 50 },
];
const CONCERT = {
  stage: { ...NAMED_ZONES[0], restSeconds: 300 },
  fanShare: 0.6,
  firstInSeconds: 20,
  everySeconds: 600,
};
const TOTAL_WEIGHT = ZONES.reduce((sum, zone) => sum + zone.weight, 0);

function randomBetween({ min, max }) {
  return min + Math.random() * (max - min);
}

function pickZone() {
  let ticket = Math.random() * TOTAL_WEIGHT;
  return ZONES.find((zone) => (ticket -= zone.weight) < 0);
}

function spotIn({ x, y, width, height }) {
  return { x: x + Math.random() * width, y: y + Math.random() * height };
}

function expectedWaitMinutes(lines, { id, perMinute }, samplingFactor) {
  return ((lines.get(id)?.people.length ?? 0) * samplingFactor) / perMinute;
}

function chooseDestination(person, { points, samplingFactor }, lines, rush) {
  const point = Math.random() < SERVICE_VISIT_CHANCE * rush ? points[Math.floor(Math.random() * points.length)] : undefined;
  person.servicePoint = point && expectedWaitMinutes(lines, point, samplingFactor) < person.patienceMinutes ? point : undefined;
  if (!person.servicePoint) {
    person.zone = pickZone();
    person.target = spotIn(person.zone);
    return;
  }
  const center = project(person.servicePoint.lat, person.servicePoint.lon);
  const reach = (person.servicePoint.radiusMeters / METERS_PER_PIXEL) * QUEUE_SPREAD * Math.sqrt(Math.random());
  const angle = Math.random() * 2 * Math.PI;
  person.target = { x: center.x + reach * Math.cos(angle), y: center.y + reach * Math.sin(angle) };
}

function joinQueue(lines, person) {
  const line = lines.get(person.servicePoint.id) ?? { people: [], served: 0 };
  lines.set(person.servicePoint.id, line);
  line.people.push(person);
  person.restSeconds = Infinity;
}

function serveQueues(lines, { points, samplingFactor }, elapsedSeconds) {
  for (const [id, line] of lines) {
    const point = points.find((candidate) => candidate.id === id);
    line.served += point ? (point.perMinute / samplingFactor / 60) * elapsedSeconds : Infinity;
    while (line.served >= 1 && line.people.length > 0) {
      line.people.shift().restSeconds = Number.MIN_VALUE;
      line.served -= 1;
    }
    if (line.people.length === 0) lines.delete(id);
  }
}

function move(person, elapsedSeconds, queueSetup, lines, rush) {
  if (person.restSeconds > 0) {
    person.restSeconds -= elapsedSeconds;
    if (person.restSeconds > 0) return;
    chooseDestination(person, queueSetup, lines, rush);
  }
  const dx = person.target.x - person.x;
  const dy = person.target.y - person.y;
  const distance = Math.hypot(dx, dy);
  const step = person.speed * elapsedSeconds;
  if (distance <= step) {
    Object.assign(person, person.target);
    if (person.servicePoint) joinQueue(lines, person);
    else person.restSeconds = person.zone.restSeconds * (0.5 + Math.random());
    return;
  }
  person.x += (dx / distance) * step;
  person.y += (dy / distance) * step;
}

function callConcert(crowd) {
  for (const person of crowd) {
    // cine sta la coada ramane acolo pana e servit
    if (person.restSeconds === Infinity || Math.random() > CONCERT.fanShare) continue;
    person.servicePoint = undefined;
    person.zone = CONCERT.stage;
    person.target = spotIn(CONCERT.stage);
    person.restSeconds = 0;
  }
}

function messageFrom(person, type, path) {
  return {
    msgId: crypto.randomUUID(),
    jump_times: JUMP_TIMES - (path.length - 2),
    type,
    id: person.id,
    path,
    ...unproject(person.x, person.y),
    ts: Math.floor(Date.now() / 1000),
  };
}

export function startSimulator(receive, queueSetup) {
  const crowd = Array.from({ length: CROWD_SIZE }, (_, index) => {
    const zone = pickZone();
    const spot = spotIn(zone);
    return {
      id: `sim-${index}`,
      ...spot,
      zone,
      target: spot,
      speed: randomBetween(WALKING_PIXELS_PER_SECOND),
      patienceMinutes: randomBetween(PATIENCE_MINUTES),
      restSeconds: Math.random() * zone.restSeconds,
      reportInSeconds: Math.random() * REPORT_INTERVAL_SECONDS,
    };
  });
  let concertInSeconds = CONCERT.firstInSeconds;
  const lines = new Map();
  let sosInSeconds = randomBetween(SOS_INTERVAL_SECONDS);
  let lastTick = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    const elapsedSeconds = (now - lastTick) / 1000;
    lastTick = now;
    const rush = 1 + RUSH_SWING * Math.sin((now / 1000 / RUSH_CYCLE_SECONDS) * 2 * Math.PI);
    serveQueues(lines, queueSetup, elapsedSeconds);
    for (const person of crowd) {
      move(person, elapsedSeconds, queueSetup, lines, rush);
      person.reportInSeconds -= elapsedSeconds;
      if (person.reportInSeconds > 0) continue;
      person.reportInSeconds = REPORT_INTERVAL_SECONDS;
      receive(messageFrom(person, "pos", [person.id, GATEWAY]));
    }
    concertInSeconds -= elapsedSeconds;
    if (concertInSeconds <= 0) {
      concertInSeconds = CONCERT.everySeconds;
      callConcert(crowd);
    }
    sosInSeconds -= elapsedSeconds;
    if (sosInSeconds > 0) return;
    sosInSeconds = randomBetween(SOS_INTERVAL_SECONDS);
    const senderIndex = Math.floor(Math.random() * crowd.length);
    const person = crowd[senderIndex];
    const relays = Array.from(
      { length: 1 + Math.floor(Math.random() * MAX_RELAYS) },
      (_, offset) => crowd[(senderIndex + offset + 1) % crowd.length].id,
    );
    receive(messageFrom(person, "sos", [person.id, ...relays, GATEWAY]));
  }, TICK_MS);
  return () => clearInterval(timer);
}
