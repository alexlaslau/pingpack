// Punctele festivalului, citite de pe harta oficială 2026 (literele de pe hartă) prin aceeași potrivire ca imaginea.
// Organizatorul le poate muta, șterge sau completa din dashboard.
export const KINDS = {
  stage: { label: "Scenă", short: "S", color: "#7B2CBF", weight: 6, radius: 35 },
  bar: { label: "Bar", short: "B", color: "#C2185B", weight: 3, radius: 12 },
  food: { label: "Mâncare", short: "M", color: "#E65100", weight: 3, radius: 12 },
  activity: { label: "Activitate", short: "A", color: "#00838F", weight: 1.5, radius: 15 },
  wc: { label: "WC", short: "WC", color: "#1565C0", weight: 1.5, radius: 8 },
  medical: { label: "Medical", short: "+", color: "#C62828", weight: 0.1, radius: 8 },
  entrance: { label: "Intrare", short: "I", color: "#2E7D32", weight: 0.3, radius: 15 },
};

const SEED = [
  ["Scena A", "stage", 43.96285, 28.642989],
  ["Scena B", "stage", 43.964641, 28.646324],
  ["Scena D", "stage", 43.963338, 28.644624],
  ["Intrare Nord", "entrance", 43.966759, 28.640994],
  ["Intrare Sud", "entrance", 43.961745, 28.645515],
  ["Medical", "medical", 43.965404, 28.640447],
  ["WC Vest", "wc", 43.965979, 28.640792],
  ["WC Nord", "wc", 43.965087, 28.64547],
  ["WC Scena A", "wc", 43.96301, 28.643864],
  ["Bar C", "bar", 43.965868, 28.641006],
  ["Bar F", "bar", 43.965923, 28.642808],
  ["Bar Nord", "bar", 43.964771, 28.645618],
  ["Bar Lidl", "bar", 43.964136, 28.64603],
  ["Bar Central", "bar", 43.963588, 28.645367],
  ["Bar J", "bar", 43.963889, 28.642627],
  ["Bar VIP", "bar", 43.962797, 28.643618],
  ["Standuri Nord", "food", 43.965277, 28.64464],
  ["Food court central", "food", 43.964087, 28.644733],
  ["Standuri Vest", "food", 43.965415, 28.642628],
  ["Zona planete", "activity", 43.964257, 28.641965],
  ["Hype", "activity", 43.962627, 28.644265],
  ["Teren P", "activity", 43.964989, 28.643407],
].map(([name, kind, lat, lon], index) => ({ id: `seed-${index}`, name, kind, lat, lon }));

const STORAGE_KEY = "nibiru.points.v2";

export function loadPoints() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (Array.isArray(saved)) return saved;
  } catch {}
  return SEED.map((point) => ({ ...point }));
}

export function savePoints(points) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(points));
}

export function resetPoints() {
  localStorage.removeItem(STORAGE_KEY);
  return loadPoints();
}
