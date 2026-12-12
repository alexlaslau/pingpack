// Alerte istorice: unde și la ce oră un loc ajunge, în mai multe zile, la un nivel de aglomerație (aceleași praguri ca heatmap-ul).
import { KINDS } from "./points.js";
import { LEVELS, levelOf } from "./heat.js";
import { STEP_MINUTES, timeLabel } from "./history.js";

const LABELS = LEVELS.map((level) => level.label);
const PLACE_KINDS = ["stage", "bar", "food", "activity", "wc"];
const SAME_TIME_MIN = 60; // episoade din zile diferite care încep la ≤1 h unul de altul sunt același tipar
const LEAD_MIN = 30;

const round15 = (minute) => Math.round(minute / STEP_MINUTES) * STEP_MINUTES;

/** Oameni/m² la un loc dintr-un număr de telefoane, ca la tabul Agenți: oameni / aria cercului locului. */
export const densityAt = (point, phones, sampling) => (phones * sampling) / (Math.PI * (KINDS[point.kind]?.radius ?? 15) ** 2);

/** Intervalele continue în care locul e la `level` sau peste, într-o zi. */
function episodes(grid, point, day, level, sampling) {
  const out = [];
  let open = null;
  grid[day].forEach((byPoint, n) => {
    const density = densityAt(point, byPoint.get(point.id) ?? 0, sampling);
    const minute = n * STEP_MINUTES;
    if (LABELS.indexOf(levelOf(density).label) >= level) {
      open ??= { day, start: minute, end: minute + STEP_MINUTES, peak: 0, peakMinute: minute };
      open.end = minute + STEP_MINUTES;
      if (density > open.peak) Object.assign(open, { peak: density, peakMinute: minute });
    } else if (open) {
      out.push(open);
      open = null;
    }
  });
  if (open) out.push(open);
  return out;
}

/**
 * Tipare care se repetă: același loc trece de `level` (index în LEVELS: 1 Aglomerat, 2 Risc, 3 Pericol) cam la aceeași oră în ≥ `minDays` zile.
 * @param {Map<string, number>[][]} grid
 */
export function recurringAlerts(grid, points, { level = 2, minDays = 2, sampling = 10 } = {}) {
  const alerts = [];
  for (const point of points.filter((p) => PLACE_KINDS.includes(p.kind))) {
    const all = grid.flatMap((_, day) => episodes(grid, point, day, level, sampling)).sort((a, b) => a.start - b.start);
    while (all.length) {
      const first = all[0].start;
      const group = all.filter((e) => e.start - first <= SAME_TIME_MIN);
      const days = [...new Set(group.map((e) => e.day))].sort();
      all.splice(0, group.length);
      if (days.length < minDays) continue;
      // o zi poate avea mai multe episoade în aceeași oră; contează primul ei
      const starts = days.map((d) => group.find((e) => e.day === d).start);
      const start = round15(starts.reduce((s, m) => s + m, 0) / starts.length);
      const end = round15(group.reduce((s, e) => s + e.end, 0) / group.length);
      const peak = group.reduce((a, b) => (b.peak > a.peak ? b : a));
      alerts.push({ point, level: LABELS[level], days, start, end, peak: { day: peak.day, minute: peak.peakMinute, density: peak.peak } });
    }
  }
  return alerts.sort((a, b) => b.days.length - a.days.length || b.peak.density - a.peak.density);
}

export function alertText(alert, totalDays) {
  const often = alert.days.length === totalDays ? "în fiecare seară" : `în ${alert.days.length} din ${totalDays} seri`;
  return `${alert.point.name} trece în ${alert.level} ${often} la ~${timeLabel(alert.start)}`;
}

export function alertAction(alert) {
  return `Pregătește personal în plus la ${alert.point.name} de la ${timeLabel(Math.max(0, alert.start - LEAD_MIN))}, cu ${LEAD_MIN} min înainte, până pe la ${timeLabel(alert.end)}.`;
}
