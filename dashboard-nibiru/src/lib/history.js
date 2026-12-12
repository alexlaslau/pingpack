// Trei zile simulate de trafic la festival, deterministe: grafic pe zi, reluarea heatmap-ului și vârful zilei.
import { KINDS } from "./points.js";
import { toMeters, fromMeters } from "./heat.js";

export const DAYS = 3;
export const DAY_START_HOUR = 16;
export const DAY_MINUTES = 12 * 60;
export const STEP_MINUTES = 15;

const PEAK_PHONES = [2200, 2800, 3200];
const WANDER_SHARE = 0.12;
const CONCERT_BOOST = 4;
const SETS = { from: 120, to: 660, count: { min: 3, max: 4 }, length: { min: 60, max: 90 } };
// minute de la 16:00 -> parte din vârf: urcă, platou 22:30-01:00, coboară
const CURVE = [[0, 0.08], [120, 0.45], [240, 0.8], [390, 1], [540, 1], [660, 0.35], [720, 0.1]];
const HOUR_FACTOR = {
  entrance: (m) => (m < 120 || m >= 630 ? 3 : 0.5),
  food: (m) => (m >= 120 && m < 330 ? 2 : 0.8),
  bar: (m) => (m >= 300 ? 2 : 0.8),
  activity: (m) => (m < 240 ? 2 : 0.6),
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const snap = (minute) => Math.round(minute / STEP_MINUTES) * STEP_MINUTES;
const pad = (n) => String(n).padStart(2, "0");

export function timeLabel(minute) {
  const total = DAY_START_HOUR * 60 + minute;
  return `${pad(Math.floor(total / 60) % 24)}:${pad(total % 60)}`;
}

function attendance(minute) {
  const i = CURVE.findIndex(([x]) => x >= minute);
  if (i === -1) return CURVE.at(-1)[1];
  if (i === 0) return CURVE[0][1];
  const [x0, y0] = CURVE[i - 1];
  const [x1, y1] = CURVE[i];
  return y0 + ((y1 - y0) * (minute - x0)) / (x1 - x0);
}

export function program(points, day) {
  return points.filter((point) => point.kind === "stage").flatMap((stage, index) => {
    const random = mulberry32(day * 1000 + index * 17 + 1);
    const count = SETS.count.min + Math.floor(random() * (SETS.count.max - SETS.count.min + 1));
    const width = (SETS.to - SETS.from) / count;
    return Array.from({ length: count }, (_, n) => {
      const length = snap(SETS.length.min + random() * (SETS.length.max - SETS.length.min));
      const start = snap(SETS.from + n * width + random() * (width - length));
      return { pointId: stage.id, start, end: start + length };
    });
  });
}

export function crowdAt(points, day, minute) {
  const total = Math.round((PEAK_PHONES[day] ?? PEAK_PHONES.at(-1)) * attendance(minute));
  const sets = program(points, day);
  const live = (point) => sets.some((set) => set.pointId === point.id && minute >= set.start && minute < set.end);
  const weighted = points.filter((point) => KINDS[point.kind]?.weight > 0).map((point) => {
    const boost = point.kind === "stage" && live(point) ? CONCERT_BOOST : 1;
    return { point, share: KINDS[point.kind].weight * (HOUR_FACTOR[point.kind]?.(minute) ?? 1) * boost };
  });
  const sum = weighted.reduce((acc, { share }) => acc + share, 0);
  const byPoint = new Map(weighted.map(({ point, share }) => [point.id, Math.floor((total * (1 - WANDER_SHARE) * share) / sum)]));
  return { total, byPoint };
}

/** @type {(point: any) => boolean} */
const ALL = () => true;

export function daySeries(points, day, include = ALL) {
  return Array.from({ length: DAY_MINUTES / STEP_MINUTES }, (_, n) => {
    const minute = n * STEP_MINUTES;
    const { total, byPoint } = crowdAt(points, day, minute);
    const phones = include === ALL ? total : points.reduce((acc, point) => acc + (include(point) ? byPoint.get(point.id) ?? 0 : 0), 0);
    return { minute, phones };
  });
}

export function dayPeak(points, day) {
  return daySeries(points, day).reduce((best, slot) => (slot.phones > best.phones ? slot : best));
}

export function phonesAt(points, day, minute, area, origin) {
  const { total, byPoint } = crowdAt(points, day, minute);
  const random = mulberry32(day * 100000 + minute * 7 + 3);
  const clamp = ({ x, y }) => ({ x: Math.min(area.maxX, Math.max(area.minX, x)), y: Math.min(area.maxY, Math.max(area.minY, y)) });
  const spots = [];
  for (const point of points) {
    const at = toMeters(point, origin);
    const { radius } = KINDS[point.kind] ?? {};
    for (let n = byPoint.get(point.id) ?? 0; n > 0; n--) {
      const angle = random() * 2 * Math.PI;
      const distance = radius * (point.kind === "stage" ? random() : Math.sqrt(random()));
      spots.push(clamp({ x: at.x + distance * Math.cos(angle), y: at.y + distance * Math.sin(angle) }));
    }
  }
  while (spots.length < total) {
    spots.push({ x: area.minX + random() * (area.maxX - area.minX), y: area.minY + random() * (area.maxY - area.minY) });
  }
  return spots.map((spot, n) => ({ id: `H-${n}`, ...fromMeters(spot, origin), ts: 0 }));
}
