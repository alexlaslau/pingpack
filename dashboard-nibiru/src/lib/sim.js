// Mii de telefoane simulate care merg între punctele festivalului, cu „concerte” care îi strâng la o scenă.
import { KINDS } from "./points.js";
import { toMeters, fromMeters } from "./heat.js";

const TICK_MS = 250;
const REPORT_SECONDS = 5;
const WALK_SPEED = { min: 0.8, max: 1.5 };
const DWELL_SECONDS = { min: 60, max: 600 };
const WANDER_CHANCE = 0.12;
const CONCERT = { share: 0.6, dwell: { min: 600, max: 1200 } };
const SOS_EVERY_SECONDS = { min: 90, max: 240 };

const between = ({ min, max }) => min + Math.random() * (max - min);

export function startSimulation({ points, origin, area, phones, receive, onSos }) {
  let speed = 1;
  const attractors = points.filter((point) => KINDS[point.kind]?.weight > 0).map((point) => ({ point, at: toMeters(point, origin) }));
  const totalWeight = attractors.reduce((sum, { point }) => sum + KINDS[point.kind].weight, 0);

  // dense: mai mulți oameni spre centru, ca în fața scenei
  const spotNear = ({ point, at }, radius = KINDS[point.kind].radius, dense = false) => {
    const angle = Math.random() * 2 * Math.PI;
    const distance = radius * (dense ? Math.random() : Math.sqrt(Math.random()));
    return clamp({ x: at.x + distance * Math.cos(angle), y: at.y + distance * Math.sin(angle) });
  };
  const clamp = ({ x, y }) => ({ x: Math.min(area.maxX, Math.max(area.minX, x)), y: Math.min(area.maxY, Math.max(area.minY, y)) });
  const pickTarget = () => {
    if (!attractors.length || Math.random() < WANDER_CHANCE) {
      return { x: between({ min: area.minX, max: area.maxX }), y: between({ min: area.minY, max: area.maxY }) };
    }
    let roll = Math.random() * totalWeight;
    const choice = attractors.find(({ point }) => (roll -= KINDS[point.kind].weight) <= 0) ?? attractors[0];
    return spotNear(choice);
  };

  const crowd = Array.from({ length: phones }, (_, index) => {
    const at = pickTarget();
    return { id: `SIM-${index}`, ...at, target: at, walk: between(WALK_SPEED), dwell: Math.random() * DWELL_SECONDS.max, report: Math.random() * REPORT_SECONDS };
  });

  let sosIn = between(SOS_EVERY_SECONDS);
  let last = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    const seconds = ((now - last) / 1000) * speed;
    last = now;
    for (const person of crowd) {
      if (person.dwell > 0) {
        person.dwell -= seconds;
        if (person.dwell <= 0) person.target = pickTarget();
      } else {
        const dx = person.target.x - person.x;
        const dy = person.target.y - person.y;
        const distance = Math.hypot(dx, dy);
        const step = person.walk * seconds;
        if (distance <= step) {
          Object.assign(person, person.target);
          person.dwell = person.concertDwell ?? between(DWELL_SECONDS);
          person.concertDwell = undefined;
        } else {
          person.x += (dx / distance) * step;
          person.y += (dy / distance) * step;
        }
      }
      person.report -= seconds;
      if (person.report <= 0) {
        person.report += REPORT_SECONDS;
        receive(message(person, "pos"));
      }
    }
    sosIn -= seconds;
    if (sosIn <= 0) {
      sosIn = between(SOS_EVERY_SECONDS);
      onSos(message(crowd[Math.floor(Math.random() * crowd.length)], "sos"));
    }
  }, TICK_MS);

  function message(person, type) {
    const { lat, lon } = fromMeters(person, origin);
    return { msgId: crypto.randomUUID(), jump_times: 5, type, id: person.id, path: [person.id, "MAC"], lat, lon, ts: Math.floor(Date.now() / 1000) };
  }

  return {
    stop: () => clearInterval(timer),
    setSpeed: (value) => { speed = value; },
    concert(stage) {
      const at = { point: stage, at: toMeters(stage, origin) };
      for (const person of crowd) {
        if (Math.random() > CONCERT.share) continue;
        person.target = spotNear(at, 40, true);
        person.dwell = 0;
        person.concertDwell = between(CONCERT.dwell);
      }
    },
  };
}
