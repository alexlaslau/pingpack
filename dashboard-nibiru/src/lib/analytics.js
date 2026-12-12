// Cifre pe stand din cele 3 zile simulate: oameni prezenți la 15 min, vizite, timp mediu stat, ora de vârf.
// Vizite = (oameni prezenți × minute) / timp mediu stat (legea lui Little), pe telefoane, înainte de „unul din N”.
// shortcut: din numărători nu se pot scoate vizitatori unici (cine revine e numărat din nou); cu istoricul live pe id de telefon, da.
import { DAYS, STEP_MINUTES, crowdAt, DAY_MINUTES, timeLabel } from "./history.js";

// shortcut: timp mediu simulat pe tip de loc; cu date live se calculează din pos-urile fiecărui telefon.
const DWELL_MINUTES = { stage: 70, bar: 30, food: 25, activity: 35, wc: 7, medical: 20, entrance: 3 };

function hash(text) {
  let h = 2166136261;
  for (const char of text) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
}

/** Oameni prezenți la fiecare punct, pe fiecare zi, la fiecare 15 minute: grid[day][slot] = Map(id -> telefoane). */
export function crowdGrid(points) {
  return Array.from({ length: DAYS }, (_, day) =>
    Array.from({ length: DAY_MINUTES / STEP_MINUTES }, (_, n) => crowdAt(points, day, n * STEP_MINUTES).byPoint),
  );
}

export function dwellMinutes(point, day) {
  const base = DWELL_MINUTES[point.kind] ?? 10;
  return Math.round(base * (0.8 + 0.4 * hash(`${point.id}:${day}`)));
}

/** Cifrele unui loc într-o zi, în telefoane. */
export function standDay(grid, point, day) {
  const series = grid[day].map((byPoint, n) => ({ minute: n * STEP_MINUTES, phones: byPoint.get(point.id) ?? 0 }));
  const dwell = dwellMinutes(point, day);
  const presence = series.reduce((sum, slot) => sum + slot.phones * STEP_MINUTES, 0);
  const peak = series.reduce((best, slot) => (slot.phones > best.phones ? slot : best), series[0]);
  return { day, series, dwell, visitors: Math.round(presence / dwell), peak };
}

/**
 * Raportul unui sponsor: standurile lui, pe zile și în total.
 * @param {Map<string, number>[][]} grid
 * @param {{ id: string, name: string, kind: string, sponsor?: string }[]} points
 * @param {string} sponsor
 */
export function sponsorReport(grid, points, sponsor) {
  const stands = points.filter((point) => point.sponsor?.trim() === sponsor);
  const days = Array.from({ length: DAYS }, (_, day) => {
    const perStand = stands.map((point) => ({ point, ...standDay(grid, point, day) }));
    const visitors = perStand.reduce((sum, s) => sum + s.visitors, 0);
    const series = grid[day].map((_, n) => ({ minute: n * STEP_MINUTES, phones: perStand.reduce((sum, s) => sum + s.series[n].phones, 0) }));
    const peak = series.reduce((best, slot) => (slot.phones > best.phones ? slot : best), series[0]);
    const dwell = visitors ? perStand.reduce((sum, s) => sum + s.dwell * s.visitors, 0) / visitors : 0;
    return { day, perStand, visitors, dwell, series, peak };
  });
  const visitors = days.reduce((sum, d) => sum + d.visitors, 0);
  const dwell = visitors ? days.reduce((sum, d) => sum + d.dwell * d.visitors, 0) / visitors : 0;
  const best = days.reduce((a, b) => (b.peak.phones > a.peak.phones ? b : a));
  return { sponsor, stands, days, visitors, dwell, peak: { day: best.day, ...best.peak } };
}

export function sponsorsOf(points) {
  return [...new Set(points.map((point) => point.sponsor?.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ro"));
}

const cell = (value) => (/[;"\n]/.test(String(value)) ? `"${String(value).replaceAll('"', '""')}"` : String(value));

/** CSV pentru Excel în română: „;” între coloane, BOM pentru diacritice, cifre în oameni (telefoane × eșantionare). */
export function reportCsv(report, sampling) {
  const rows = [["Sponsor", "Stand", "Ziua", "Interval", "Oameni prezenți", "Vizite în zi", "Timp mediu stat (min)"]];
  for (const day of report.days) {
    for (const stand of day.perStand) {
      for (const slot of stand.series) {
        rows.push([report.sponsor, stand.point.name, day.day + 1, `${timeLabel(slot.minute)}-${timeLabel(slot.minute + STEP_MINUTES)}`, slot.phones * sampling, stand.visitors * sampling, stand.dwell]);
      }
    }
  }
  return "﻿" + rows.map((row) => row.map(cell).join(";")).join("\r\n");
}
