// Prognoza pentru ziua de mâine din zilele trecute: forma = media pe fiecare interval de 15 min, nivelul = ultima zi × creșterea aleasă.
// Plus un spor la orele cu headlineri în programul de mâine. Estimare simplă, nu un model statistic.
import { timeLabel } from "./history.js";

// shortcut: „headliner” = set care începe între 22:00 și 01:00 (platoul serii); cu un program real se marchează din line-up.
const HEADLINER = { from: 360, to: 540 };
const HEADLINER_BOOST = 0.1;

const sum = (series) => series.reduce((s, slot) => s + slot.phones, 0);

/** Creșterea medie de la o zi la următoarea, din totalul zilei (ex. 0,15 = +15%). */
export function dayTrend(totals) {
  if (totals.length < 2) return 0;
  const ratios = totals.slice(1).map((series, d) => sum(series) / sum(totals[d]));
  return ratios.reduce((s, r) => s + r, 0) / ratios.length - 1;
}

export const headliners = (sets) => sets.filter((set) => set.start >= HEADLINER.from && set.start < HEADLINER.to);

/**
 * @param {{ minute: number, phones: number }[][]} totals oamenii din festival pe zile, la 15 min (telefoane)
 * @param {{ start: number, end: number }[]} sets programul de mâine
 * @param {number} growth creșterea față de ultima zi (0,1 = +10%)
 */
export function forecastDay(totals, sets, growth) {
  const last = totals.at(-1);
  const avg = last.map((_, n) => totals.reduce((s, series) => s + series[n].phones, 0) / totals.length);
  const scale = (sum(last) / avg.reduce((s, v) => s + v, 0)) * (1 + growth);
  const tops = headliners(sets);
  const rows = last.map((slot, n) => {
    const values = totals.map((series) => series[n].phones);
    const boosted = tops.some((set) => slot.minute >= set.start && slot.minute < set.end);
    return { minute: slot.minute, days: values, band: [Math.min(...values), Math.max(...values)], forecast: Math.round(avg[n] * scale * (boosted ? 1 + HEADLINER_BOOST : 1)), boosted };
  });
  const peak = rows.reduce((a, b) => (b.forecast > a.forecast ? b : a));
  return { rows, peak: { minute: peak.minute, phones: peak.forecast }, headliners: tops.length };
}

export const forecastLabel = (f, sampling) => `vârf estimat la ${timeLabel(f.peak.minute)}, ~${Math.round(f.peak.phones * sampling).toLocaleString("ro-RO")} oameni`;
