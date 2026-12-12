// Heatmap pe celule de teren, în metri: fără DOM, ca să se poată testa.
export const CELL_METERS = 15;
export const K_ANONYMITY = 5;
const METERS_PER_DEGREE = 111_320;

export const LEVELS = [
  { max: 2, label: "Liber", color: [46, 139, 87] },
  { max: 3.5, label: "Aglomerat", color: [214, 168, 0] },
  { max: 5, label: "Risc", color: [226, 96, 20] },
  { max: Infinity, label: "Pericol", color: [140, 10, 10] },
];

export function levelOf(density) {
  return LEVELS.find((level) => density < level.max);
}

export function toMeters({ lat, lon }, origin) {
  return {
    x: (lon - origin.lon) * METERS_PER_DEGREE * Math.cos((origin.lat * Math.PI) / 180),
    y: (origin.lat - lat) * METERS_PER_DEGREE,
  };
}

export function fromMeters({ x, y }, origin) {
  return {
    lat: origin.lat - y / METERS_PER_DEGREE,
    lon: origin.lon + x / (METERS_PER_DEGREE * Math.cos((origin.lat * Math.PI) / 180)),
  };
}

/** Ultima poziție a fiecărui telefon; o poziție mai veche nu o înlocuiește pe una nouă. */
export class People {
  constructor() {
    this.byId = new Map();
  }

  update({ id, lat, lon, ts }) {
    const known = this.byId.get(id);
    if (known && known.ts > ts) return false;
    this.byId.set(id, { lat, lon, ts });
    return true;
  }

  forgetOlderThan(ts) {
    for (const [id, person] of this.byId) if (person.ts < ts) this.byId.delete(id);
  }

  clear() {
    this.byId.clear();
  }

  get size() {
    return this.byId.size;
  }
}

/** Celulele de `size` metri cu cel puțin K_ANONYMITY telefoane, cu densitatea estimată în oameni/m². */
export function buildCells(people, origin, peoplePerPhone, size = CELL_METERS) {
  const counts = new Map();
  for (const person of people) {
    const { x, y } = toMeters(person, origin);
    const key = `${Math.floor(x / size)},${Math.floor(y / size)}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const cells = [];
  for (const [key, phones] of counts) {
    if (phones < K_ANONYMITY) continue;
    const [i, j] = key.split(",").map(Number);
    const density = (phones * peoplePerPhone) / (size * size);
    cells.push({ i, j, size, phones, density, level: levelOf(density) });
  }
  return cells.sort((a, b) => b.density - a.density);
}

export function cellCorners({ i, j, size = CELL_METERS }, origin) {
  return {
    northWest: fromMeters({ x: i * size, y: j * size }, origin),
    southEast: fromMeters({ x: (i + 1) * size, y: (j + 1) * size }, origin),
    center: fromMeters({ x: (i + 0.5) * size, y: (j + 0.5) * size }, origin),
  };
}

export function distanceMeters(a, b) {
  const { x, y } = toMeters(b, a);
  return Math.hypot(x, y);
}
