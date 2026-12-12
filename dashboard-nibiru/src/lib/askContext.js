// Rezumatul JSON pe care îl primește chatul de analiză: aceleași cifre ca ecranul Analiză, în oameni (telefoane × eșantionare).
import { DAYS, daySeries, program, timeLabel } from "./history.js";
import { sponsorReport, sponsorsOf, standDay } from "./analytics.js";
import { alertAction, alertText, recurringAlerts } from "./alerts.js";
import { dayTrend, forecastDay } from "./forecast.js";

// aceleași nume ca KIND_PLURAL din kinds.tsx (care trage iconițe React, deci nu se poate importa în node)
const KIND_NAMES = { stage: "scenă", bar: "bar", food: "mâncare", activity: "activitate", wc: "WC", medical: "medical", entrance: "intrare" };
const PLACE_KINDS = ["stage", "bar", "food", "activity", "wc"];
const SLOTS_PER_HOUR = 4;

const dayName = (day) => `Ziua ${day + 1}`;
const round = (value) => Math.round(value);

/**
 * @param {{ points: { id: string, name: string, kind: string, sponsor?: string }[], grid: Map<string, number>[][], sampling: number,
 *   settings?: { level?: number, minDays?: number, growth?: number | null } }} input  aceleași setări ca widgeturile din Rapoarte
 */
export function askContext({ points, grid, sampling, settings = {} }) {
  const people = (phones) => round(phones * sampling);
  const at = (slot) => ({ ora: timeLabel(slot.minute), oameni: people(slot.phones) });

  const days = Array.from({ length: DAYS }, (_, day) => {
    const series = daySeries(points, day);
    const peak = series.reduce((a, b) => (b.phones > a.phones ? b : a));
    const hours = [];
    for (let n = 0; n < series.length; n += SLOTS_PER_HOUR) {
      const hour = series.slice(n, n + SLOTS_PER_HOUR);
      hours.push({ ora: timeLabel(hour[0].minute), oameniMaxim: people(Math.max(...hour.map((s) => s.phones))) });
    }
    return { zi: dayName(day), varf: at(peak), peOre: hours };
  });

  const places = points
    .filter((point) => PLACE_KINDS.includes(point.kind))
    .map((point) => {
      const perDay = Array.from({ length: DAYS }, (_, day) => standDay(grid, point, day));
      const visits = perDay.reduce((sum, d) => sum + d.visitors, 0);
      const best = perDay.reduce((a, b) => (b.peak.phones > a.peak.phones ? b : a));
      return {
        nume: point.name,
        tip: KIND_NAMES[point.kind],
        ...(point.sponsor?.trim() && { sponsor: point.sponsor.trim() }),
        vizite: people(visits),
        timpMediuMin: round(visits ? perDay.reduce((sum, d) => sum + d.dwell * d.visitors, 0) / visits : 0),
        varf: { zi: dayName(best.day), ...at(best.peak) },
        peZile: perDay.map((d) => ({ zi: dayName(d.day), vizite: people(d.visitors), timpMediuMin: d.dwell, varf: at(d.peak) })),
      };
    })
    .sort((a, b) => b.vizite - a.vizite);

  const visitsByKind = Object.fromEntries(
    PLACE_KINDS.map((kind) => {
      const ofKind = places.filter((p) => p.tip === KIND_NAMES[kind]);
      return [KIND_NAMES[kind], { total: ofKind.reduce((s, p) => s + p.vizite, 0), peZile: Array.from({ length: DAYS }, (_, d) => ofKind.reduce((s, p) => s + p.peZile[d].vizite, 0)) }];
    }),
  );

  const sponsors = sponsorsOf(points).map((name) => {
    const report = sponsorReport(grid, points, name);
    return {
      sponsor: name,
      standuri: report.stands.map((s) => s.name),
      vizite: people(report.visitors),
      timpMediuMin: round(report.dwell),
      varf: { zi: dayName(report.peak.day), ...at(report.peak) },
      peZile: report.days.map((d) => ({ zi: dayName(d.day), vizite: people(d.visitors), varf: at(d.peak) })),
    };
  });

  const totals = Array.from({ length: DAYS }, (_, day) => daySeries(points, day));
  const alerts = recurringAlerts(grid, points, { level: settings.level ?? 2, minDays: settings.minDays ?? 2, sampling }).slice(0, 15).map((a) => ({
    text: alertText(a, DAYS),
    loc: a.point.name,
    nivel: a.level,
    zile: a.days.map(dayName),
    dela: timeLabel(a.start),
    panaLa: timeLabel(a.end),
    densitateMaxima: Math.round(a.peak.density * 10) / 10,
    actiune: alertAction(a),
  }));
  const growth = settings.growth ?? dayTrend(totals);
  const forecast = forecastDay(totals, program(points, DAYS - 1), growth);
  const tomorrow = {
    zi: dayName(DAYS),
    cresterePct: round(growth * 100),
    program: `programul din ${dayName(DAYS - 1)} (cel de mâine nu e introdus)`,
    varf: at(forecast.peak),
    peOre: forecast.rows.filter((_, n) => n % SLOTS_PER_HOUR === 0).map((r) => ({ ora: timeLabel(r.minute), oameni: people(r.forecast), minimZile: people(r.band[0]), maximZile: people(r.band[1]) })),
  };

  return {
    note: `Date simulate pentru Nibiru 2026, 3 zile, fiecare de la 16:00 la 04:00. Cifrele sunt estimări: telefoanele cu PingPack înmulțite cu ${sampling} (unul din ${sampling} oameni are app-ul). Vizitele = oameni prezenți × minute / timp mediu stat; cine revine e numărat din nou. "vizitePeTip.peZile" e în ordinea Ziua 1, 2, 3. "alerteRecurente" = locuri care trec de pragul de aglomerație (oameni/m²) cam la aceeași oră în mai multe zile. "prognozaMaine" = media zilelor scalată la ultima zi × creștere, cu spor la headlineri; e o estimare.`,
    zile: days,
    vizitePeTip: visitsByKind,
    locuri: places,
    sponsori: sponsors,
    alerteRecurente: alerts,
    prognozaMaine: tomorrow,
    puncte: points.map((p) => ({ nume: p.name, tip: KIND_NAMES[p.kind] ?? p.kind, ...(p.sponsor?.trim() && { sponsor: p.sponsor.trim() }) })),
  };
}
