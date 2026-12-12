import { solveAffine, apply } from "./lib/overlay.js";

export type Geo = { lat: number; lon: number };
export type Pixel = { x: number; y: number };
export type Pair = { u: number; v: number; lat: number; lon: number };
export type Overlay = { src: string; pairs: Pair[] };

const KEY = "nibiru.overlay.v1";
// Harta oficială 2026, potrivită pe OpenStreetMap după calea ferată, Str. Emil Costinescu și aleile din parc.
export const OFFICIAL_MAP: Overlay = {
  src: "nibiru-harta-2026-hd.webp", // aceeași zonă ca versiunea 1180×1020, la 2332×2016
  pairs: [
    { u: 0, v: 0, lat: 43.967866730458326, lon: 28.641322610166043 },
    { u: 2332, v: 0, lat: 43.96576155393894, lon: 28.649358718564372 },
    { u: 0, v: 2016, lat: 43.962866944704864, lon: 28.638794303096972 },
  ],
};

export function loadOverlay(): Overlay {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    // harta oficială veche, salvată înainte de versiunea HD, trece pe cea nouă
    if (saved?.src && saved.src !== "nibiru-harta-2026.webp" && saved.pairs?.length === 3) return { src: saved.src, pairs: saved.pairs };
  } catch {}
  return OFFICIAL_MAP;
}

/** false = imaginea e prea mare pentru localStorage: rămâne doar până la reîncărcare. */
export function saveOverlay(overlay: Overlay | null) {
  try {
    if (overlay) localStorage.setItem(KEY, JSON.stringify(overlay));
    else localStorage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}

/** Transformările imagine ↔ coordonate din cele 3 perechi; diferențele față de primul punct țin calculul precis. */
export function projection(pairs: Pair[]) {
  const [o] = pairs;
  const toImage = solveAffine(pairs.map((p) => ({ u: p.lon - o.lon, v: p.lat - o.lat, x: p.u, y: p.v })));
  const toGeo = solveAffine(pairs.map((p) => ({ u: p.u, v: p.v, x: p.lon - o.lon, y: p.lat - o.lat })));
  if (!toImage || !toGeo) return null;
  return {
    toImage: ({ lat, lon }: Geo): Pixel => apply(toImage, { u: lon - o.lon, v: lat - o.lat }),
    toGeo: (pixel: Pixel): Geo => {
      const { x, y } = apply(toGeo, { u: pixel.x, v: pixel.y });
      return { lat: o.lat + y, lon: o.lon + x };
    },
  };
}

export type Projection = NonNullable<ReturnType<typeof projection>>;
