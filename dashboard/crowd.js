import { NAMED_ZONES, SQUARE_METERS_PER_PIXEL } from "./festival.js";

export const K_ANONYMITY = 5;
const PEOPLE_PER_PHONE = 100;
export const COMFORTABLE_DENSITY = 2;
export const RISKY_DENSITY = 4;
export const CRUSH_DENSITY = 5;
const DARKEST_DENSITY = 7;
export const HISTORY_SECONDS = 180;
const MIN_TREND_SECONDS = 60;
const FORECAST_SECONDS = 300;

const DENSITY_COLORS = [
  { density: 0, color: "oklch(0.87 0.15 145)" },
  { density: COMFORTABLE_DENSITY, color: "oklch(0.86 0.16 95)" },
  { density: RISKY_DENSITY, color: "oklch(0.7 0.17 50)" },
  { density: CRUSH_DENSITY, color: "oklch(0.56 0.2 27)" },
  { density: DARKEST_DENSITY, color: "oklch(0.36 0.13 22)" },
];

const decimal = new Intl.NumberFormat("ro-RO", { maximumFractionDigits: 1 });
export const formatDensity = (density) => decimal.format(density);

export function densityOf(phones, areaPixels) {
  return (phones * PEOPLE_PER_PHONE) / (areaPixels * SQUARE_METERS_PER_PIXEL);
}

export function densityColor(density) {
  const upper = DENSITY_COLORS.findIndex((stop) => stop.density >= density);
  if (upper <= 0) return DENSITY_COLORS.at(upper).color;
  const low = DENSITY_COLORS[upper - 1];
  const high = DENSITY_COLORS[upper];
  const share = (100 * (density - low.density)) / (high.density - low.density);
  return `color-mix(in oklch, ${high.color} ${share}%, ${low.color})`;
}

export function zoneAt({ x, y }) {
  return NAMED_ZONES.find((zone) => x >= zone.x && x < zone.x + zone.width && y >= zone.y && y < zone.y + zone.height);
}

function trendPerSecond(samples) {
  const meanT = samples.reduce((sum, { t }) => sum + t, 0) / samples.length;
  const meanDensity = samples.reduce((sum, { density }) => sum + density, 0) / samples.length;
  let covariance = 0;
  let variance = 0;
  for (const { t, density } of samples) {
    covariance += (t - meanT) * (density - meanDensity);
    variance += (t - meanT) ** 2;
  }
  return covariance / variance;
}

export function assessCrowd(zone, samples) {
  const density = samples.at(-1).density;
  const slope = samples.at(-1).t - samples[0].t >= MIN_TREND_SECONDS ? trendPerSecond(samples) : 0;
  const secondsToCrush = density >= CRUSH_DENSITY ? 0 : slope > 0 ? (CRUSH_DENSITY - density) / slope : null;
  return {
    zone,
    density,
    forecastDensity: Math.max(0, density + slope * FORECAST_SECONDS),
    forecastMinutes: FORECAST_SECONDS / 60,
    crushDensity: CRUSH_DENSITY,
    secondsToCrush,
    atRisk: secondsToCrush !== null && secondsToCrush <= FORECAST_SECONDS,
  };
}

export function describeCrowdRisk({ density, forecastDensity, forecastMinutes, crushDensity, secondsToCrush }) {
  if (secondsToCrush === 0) {
    return `${formatDensity(density)} pers/m² acum, peste pragul de pericol de ${crushDensity} pers/m². Opriți accesul spre zonă și deschideți căile de ieșire.`;
  }
  const when = secondsToCrush < 60 ? "în mai puțin de un minut" : `în aproximativ ${Math.round(secondsToCrush / 60)} min`;
  return `${formatDensity(density)} pers/m² acum, ${formatDensity(forecastDensity)} estimat peste ${forecastMinutes} min. Atinge pragul de pericol (${crushDensity} pers/m²) ${when}. Redirecționați fluxul spre alte zone.`;
}
