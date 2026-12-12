import { unproject } from "./festival.js";

const METERS_PER_DEGREE = 111320;
const OVERLOAD_TOLERANCE = 1.25;

export const STAFF_ZONES = [
  { name: "Scena principală", x: 280, y: 50, width: 440, height: 250 },
  { name: "Scena 2", x: 760, y: 300, width: 190, height: 180 },
  { name: "Food court", x: 120, y: 360, width: 200, height: 140 },
  { name: "Punct medical", x: 560, y: 460, width: 70, height: 60 },
  { name: "Camping", x: 50, y: 600, width: 330, height: 200 },
  { name: "WC", x: 700, y: 640, width: 90, height: 50 },
  { name: "Intrare principală", x: 460, y: 760, width: 80, height: 60 },
  { name: "Intrare vest", x: 20, y: 395, width: 60, height: 70 },
];

export function zoneAt(x, y) {
  return STAFF_ZONES.find((zone) => x >= zone.x && x < zone.x + zone.width && y >= zone.y && y < zone.y + zone.height);
}

function centerOf({ x, y, width, height }) {
  return { x: x + width / 2, y: y + height / 2 };
}

function metersBetween(a, b) {
  const from = unproject(a.x, a.y);
  const to = unproject(b.x, b.y);
  const north = (from.lat - to.lat) * METERS_PER_DEGREE;
  const east = (from.lon - to.lon) * METERS_PER_DEGREE * Math.cos((from.lat * Math.PI) / 180);
  return Math.hypot(north, east);
}

export function neededAgents(crowd, peoplePerAgent) {
  return Math.ceil(crowd / peoplePerAgent);
}

function busierFirst(a, b) {
  return b.crowd * a.staffed - a.crowd * b.staffed || b.crowd - a.crowd;
}

export function recommendMoves({ crowdByZone, staff, norms }) {
  const moves = new Map();
  for (const [role, peoplePerAgent] of Object.entries(norms)) {
    const ofRole = staff.filter((agent) => agent.role === role);
    const balance = new Map(
      STAFF_ZONES.map((zone) => {
        const crowd = crowdByZone[zone.name] ?? 0;
        const assigned = ofRole.filter((agent) => agent.zone === zone.name).length;
        return [zone.name, {
          zone,
          crowd,
          assigned,
          staffed: assigned,
          spare: assigned - neededAgents(crowd, peoplePerAgent),
          overloaded: crowd > assigned * peoplePerAgent * OVERLOAD_TOLERANCE,
        }];
      }),
    );
    const candidates = ofRole.filter((agent) => agent.free && balance.has(agent.zone));
    for (;;) {
      const target = [...balance.values()].filter((entry) => entry.overloaded && entry.spare < 0).sort(busierFirst)[0];
      if (!target) break;
      const destination = centerOf(target.zone);
      const nearest = candidates
        .filter((agent) => balance.get(agent.zone).spare > 0)
        .map((agent) => ({ agent, meters: metersBetween(agent, destination) }))
        .sort((a, b) => a.meters - b.meters)[0];
      if (!nearest) break;
      candidates.splice(candidates.indexOf(nearest.agent), 1);
      const source = balance.get(nearest.agent.zone);
      source.spare -= 1;
      source.staffed -= 1;
      target.spare += 1;
      target.staffed += 1;
      const key = `${role}|${source.zone.name}|${target.zone.name}`;
      if (!moves.has(key)) {
        moves.set(key, {
          key,
          role,
          from: source.zone.name,
          to: target.zone.name,
          agents: [],
          meters: 0,
          crowd: target.crowd,
          assigned: target.assigned,
          peoplePerAgent,
        });
      }
      const move = moves.get(key);
      move.agents.push(nearest.agent.id);
      move.meters = Math.max(move.meters, nearest.meters);
    }
  }
  return [...moves.values()];
}
