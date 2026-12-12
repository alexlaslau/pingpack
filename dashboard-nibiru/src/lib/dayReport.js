// „Ziua N în 30 de secunde”: cifrele raportului de final de zi, calculate local. Textul AI doar le povestește.
import { DAYS, timeLabel } from "./history.js";
import { standDay } from "./analytics.js";
import { alertAction, alertText } from "./alerts.js";
import { pipelineStats } from "./pipeline.js";

const PLACE_KINDS = ["stage", "bar", "food", "activity"];
const people = (phones, sampling) => Math.round(phones * sampling);

/**
 * @param {{ points: any[], grid: Map<string, number>[][], totals: { minute: number, phones: number }[][], day: number, sampling: number,
 *   alerts: any[], forecast: { peak: { minute: number, phones: number } }, liveDay: number, sos: { id: string, ts: number }[], cycles: any[] }} input
 * SOS-urile și ciclurile agenților sunt ale sesiunii live de acum, pe care App o rulează ca `liveDay`; celelalte zile n-au incidente înregistrate.
 */
export function dayReport({ points, grid, totals, day, sampling, alerts, forecast, liveDay, sos, cycles }) {
  const series = totals[day];
  const peak = series.reduce((a, b) => (b.phones > a.phones ? b : a));
  const top = points
    .filter((p) => PLACE_KINDS.includes(p.kind))
    .map((point) => ({ point, ...standDay(grid, point, day) }))
    .sort((a, b) => b.visitors - a.visitors)
    .slice(0, 5)
    .map((s) => ({ nume: s.point.name, vizite: people(s.visitors, sampling), varf: { ora: timeLabel(s.peak.minute), oameni: people(s.peak.phones, sampling) } }));
  const recurring = alerts.filter((a) => a.days.includes(day)).slice(0, 5).map((a) => ({ text: alertText(a, DAYS), actiune: alertAction(a) }));
  const live = day === liveDay;
  const stats = live ? pipelineStats(cycles) : null;
  const tomorrow = day + 1 < DAYS
    ? { zi: `Ziua ${day + 2}`, sursa: "simulată", ...(() => { const p = totals[day + 1].reduce((a, b) => (b.phones > a.phones ? b : a)); return { ora: timeLabel(p.minute), oameni: people(p.phones, sampling) }; })() }
    : { zi: `Ziua ${DAYS + 1}`, sursa: "prognoză", ora: timeLabel(forecast.peak.minute), oameni: people(forecast.peak.phones, sampling) };

  const recommendations = [
    `Toată echipa pe poziții înainte de ${timeLabel(Math.max(0, peak.minute - 30))}: vârful zilei a fost la ${timeLabel(peak.minute)}, cu ${people(peak.phones, sampling).toLocaleString("ro-RO")} oameni.`,
    ...recurring.slice(0, 2).map((a) => a.actiune),
    top[0] && `${top[0].nume} a avut cele mai multe vizite (${top[0].vizite.toLocaleString("ro-RO")}); verifică stocul și personalul de acolo înainte de ${top[0].varf.ora}.`,
    stats && stats.critic > stats.human && `${stats.critic - stats.human} din acțiunile aprobate de Critic n-au primit „aprobat” de la om; uită-te la ele în tabul Agenți.`,
    `${tomorrow.zi} (${tomorrow.sursa}): vârf la ${tomorrow.ora}, ~${tomorrow.oameni.toLocaleString("ro-RO")} oameni. Planifică turele în jurul acestei ore.`,
  ].filter(Boolean).slice(0, 5);

  return {
    zi: `Ziua ${day + 1}`,
    note: "Date simulate. Cifrele sunt estimări: telefoanele cu PingPack × eșantionare.",
    varf: { ora: timeLabel(peak.minute), oameni: people(peak.phones, sampling) },
    topLocuri: top,
    alerteRecurente: recurring,
    incidente: live
      ? { sursa: "sesiunea live de acum", sos: sos.length, ultimele: sos.slice(0, 5).map((s) => ({ id: s.id, ora: new Date(s.ts).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" }) })) }
      : { sursa: "nicio înregistrare", sos: null },
    agenti: stats ? { cicluri: stats.runs, propuse: stats.proposed, aprobateCritic: stats.critic, aprobateOm: stats.human } : null,
    maine: tomorrow,
    recomandari: recommendations,
  };
}

/** Textul de rezervă când serverul AI nu răspunde: aceleași cifre, puse în propoziții fixe. */
export function reportText(r) {
  const n = (v) => v.toLocaleString("ro-RO");
  return [
    `${r.zi}: vârful a fost la ${r.varf.ora}, cu ${n(r.varf.oameni)} oameni în festival.${r.topLocuri.length ? ` Cele mai vizitate locuri: ${r.topLocuri.slice(0, 3).map((p) => `${p.nume} (${n(p.vizite)})`).join(", ")}.` : ""}`,
    r.alerteRecurente.length ? `Tipare care se repetă: ${r.alerteRecurente.map((a) => a.text).join("; ")}.` : "Niciun loc n-a trecut de prag în mai multe zile la aceeași oră.",
    r.incidente.sos === null ? "Nu avem incidente înregistrate pentru această zi simulată." : r.incidente.sos ? `În sesiunea live de acum au fost ${n(r.incidente.sos)} SOS-uri.` : "În sesiunea live de acum n-a fost niciun SOS.",
    r.agenti ? `Agenții au rulat ${r.agenti.cicluri === 1 ? "un ciclu" : `${r.agenti.cicluri} cicluri`}: ${r.agenti.propuse} acțiuni propuse, ${r.agenti.aprobateCritic} aprobate de Critic, ${r.agenti.aprobateOm} aprobate de om.` : "Pentru această zi nu există decizii ale agenților (rulează doar în sesiunea live).",
    `${r.maine.zi} (${r.maine.sursa}): vârf la ${r.maine.ora}, cu ~${n(r.maine.oameni)} oameni.`,
  ].join("\n\n");
}
