// Pipeline-ul de agenți (tabul Agenți): Percepție → Prognoză → Dispecer → Critic → Om. Pași puri, fără DOM, ca să se poată testa.
import { KINDS } from "./points.js";
import { levelOf } from "./heat.js";
import { DAY_START_HOUR } from "./history.js";
import { ruleRecommendations, spareOf } from "./staff.js";

export const STEPS = ["perception", "forecast", "dispatcher", "critic", "human"];
export const HISTORY = 6;
export const FORECAST_MIN = 10;
const SOON_MIN = 30;
const SET_BOOST = 1.5;
const MAX_GROWTH = 2;
const LEVELS = ["Liber", "Aglomerat", "Risc", "Pericol"];
// Haiku 5.5: 0,10 $ / 1M tokeni de intrare, 0,50 $ / 1M de ieșire
const PRICE = { input: 0.1 / 1e6, output: 0.5 / 1e6 };

const worse = (a, b) => (LEVELS.indexOf(a) >= LEVELS.indexOf(b) ? a : b);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const levelFor = (kind, people) => {
  const radius = KINDS[kind]?.radius ?? 15;
  return levelOf(people / (Math.PI * radius * radius)).label;
};

export const costOf = (usage) => (usage ? usage.input_tokens * PRICE.input + usage.output_tokens * PRICE.output : null);

/** Minutul din ziua de festival (0 = 16:00) după ceasul real, ca să fie comparat cu `program`. */
export const festivalMinute = (date) => (date.getHours() * 60 + date.getMinutes() - DAY_START_HOUR * 60 + 1440) % 1440;

/** Scenele care au un set ce începe în următoarele 30 de minute. */
export const upcomingStages = (sets, minute) => [...new Set(sets.filter((set) => set.start > minute && set.start - minute <= SOON_MIN).map((set) => set.name))];

/** Istoricul pentru trend: ultimele ≤6 snapshot-uri, câte unul pe ciclu. */
export const remember = (history, snapshot, at) =>
  [...history, { at, crowd: Object.fromEntries(snapshot.zones.map((zone) => [zone.name, zone.crowd])) }].slice(-HISTORY);

function slopeOf(samples) {
  if (samples.length < 2) return 0;
  const mx = samples.reduce((s, [x]) => s + x, 0) / samples.length;
  const my = samples.reduce((s, [, y]) => s + y, 0) / samples.length;
  const den = samples.reduce((s, [x]) => s + (x - mx) ** 2, 0);
  return den ? samples.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0) / den : 0;
}

export function perceive(snapshot) {
  const people = snapshot.zones.reduce((n, zone) => n + zone.crowd, 0);
  const sos = snapshot.zones.reduce((n, zone) => n + zone.sos, 0);
  return `${snapshot.zones.length} zone · ${people.toLocaleString("ro-RO")} oameni · ${sos} SOS`;
}

/**
 * Prognoză la 10 min: trend liniar (cele mai mici pătrate) pe istoricul de ≤6 snapshot-uri, extrapolat, plus ×1,5 la scenele
 * cu un set care începe în ≤30 min după `program` comparat cu ora reală.
 * shortcut: trendul e plafonat la dublul aglomerației de acum, fiindcă 2,5 min de date extrapolate la 10 min amplifică zgomotul; de înlocuit cu un model pe date reale.
 */
export function forecastZones(history, snapshot, upcoming = []) {
  const zones = snapshot.zones.map((zone) => {
    const samples = history.filter((h) => zone.name in h.crowd).map((h) => [h.at, h.crowd[zone.name]]);
    const trend = Math.min(Math.max(0, zone.crowd + slopeOf(samples) * FORECAST_MIN * 60_000), zone.crowd * MAX_GROWTH);
    const boosted = upcoming.includes(zone.name);
    const forecastCrowd = Math.round(trend * (boosted ? SET_BOOST : 1));
    return { name: zone.name, crowd: zone.crowd, level: zone.level, forecastCrowd, forecastLevel: levelFor(zone.kind, forecastCrowd), boosted };
  });
  const escalations = zones.filter((z) => LEVELS.indexOf(z.forecastLevel) > LEVELS.indexOf(z.level)).map((z) => ({ name: z.name, from: z.level, to: z.forecastLevel }));
  return { zones, escalations };
}

export const escalationLabel = (e) => `${e.name}: ${e.from} → ${e.to} în ~${FORECAST_MIN} min`;

/** Regulile din staff.js, dar cu nivelul prognozat dacă e mai rău, ca prioritatea să țină cont de ce urmează. */
export function localDispatch(snapshot, forecast = []) {
  const ahead = new Map(forecast.map((f) => [f.name, f.forecastLevel]));
  return ruleRecommendations({ ...snapshot, zones: snapshot.zones.map((zone) => ({ ...zone, level: worse(ahead.get(zone.name) ?? zone.level, zone.level) })) });
}

/** Criticul determinist: nu lua oameni dintr-o zonă cu SOS sau prognoză Risc/Pericol și nu muta mai mult decât surplusul ei. */
export function localCritique(snapshot, forecast, actions) {
  const zones = new Map(snapshot.zones.map((zone) => [zone.name, zone]));
  const ahead = new Map(forecast.map((f) => [f.name, f]));
  const left = new Map();
  return actions.map((action, index) => {
    const verdict = (ok, reason) => ({ index, verdict: ok ? "aprobat" : "respins", reason });
    if (action.type === "call_extra") return verdict(true, `Chemarea de oameni în plus la ${action.to} nu slăbește altă zonă.`);
    const zone = zones.get(action.from);
    if (!zone?.roles[action.role]) return verdict(false, `${action.from} nu e o zonă din snapshot.`);
    if (zone.sos) return verdict(false, `${zone.name} are ${plural(zone.sos, "SOS deschis", "SOS-uri deschise")}, nu luăm oameni de acolo.`);
    const f = ahead.get(zone.name);
    if (f && (f.forecastLevel === "Risc" || f.forecastLevel === "Pericol")) return verdict(false, `${zone.name} va fi în ${f.forecastLevel} în ~${FORECAST_MIN} min (${f.forecastCrowd} oameni), nu luăm oameni de acolo.`);
    const key = `${zone.name}|${action.role}`;
    const spare = left.get(key) ?? spareOf(zone.roles[action.role]);
    if (action.count > spare) return verdict(false, `${zone.name} are doar ${spare} ${action.role} în plus, nu ${action.count}.`);
    left.set(key, spare - action.count);
    return verdict(true, `${zone.name} are ${spare} ${action.role} în plus, fără SOS și fără risc prognozat.`);
  });
}

const isVerdicts = (verdicts, n) =>
  Array.isArray(verdicts) && verdicts.length === n && verdicts.every((v, i) => v?.index === i && (v.verdict === "aprobat" || v.verdict === "respins") && typeof v.reason === "string");

const verdictSummary = (verdicts) => {
  const ok = verdicts.filter((v) => v.verdict === "aprobat").length;
  return `${plural(ok, "aprobată", "aprobate")} · ${plural(verdicts.length - ok, "respinsă", "respinse")}`;
};

function humanStep(step, cycle) {
  const approved = approvedActions(cycle);
  const decided = approved.filter(({ index }) => cycle.decisions[index]).length;
  const waiting = approved.length - decided;
  return {
    ...step,
    status: waiting ? "working" : "done",
    output: approved.map(({ index }) => ({ index, decision: cycle.decisions[index] ?? null })),
    summary: !approved.length ? "nimic de decis" : waiting ? `${waiting} așteaptă decizia` : `${plural(approved.filter(({ index }) => cycle.decisions[index] === "aprobat").length, "aprobată", "aprobate")} de om`,
  };
}

/** Acțiunile Dispecerului pe care Criticul le-a aprobat, cu indexul lor din lista Dispecerului. */
export function approvedActions(cycle) {
  const verdicts = cycle.steps.critic.output ?? [];
  return (cycle.steps.dispatcher.output ?? []).map((action, index) => ({ action, index, verdict: verdicts[index] })).filter((x) => x.verdict?.verdict === "aprobat");
}

/** Decizia omului pe o acțiune aprobată de Critic. */
export function decide(cycle, index, decision, at = Date.now()) {
  const next = { ...cycle, decisions: { ...cycle.decisions, [index]: decision } };
  const human = humanStep(cycle.steps.human, next);
  return { ...next, steps: { ...next.steps, human: human.status === "done" && !cycle.steps.human.ms ? { ...human, ms: at - cycle.steps.human.startedAt } : human } };
}

/**
 * Un ciclu complet. `recommend` și `critique` sunt apelurile la server (aruncă dacă nu răspunde); atunci se folosesc regulile locale.
 * `onUpdate` primește un ciclu nou după fiecare schimbare de pas.
 */
export async function runCycle({ id, snapshot, history, upcoming, recommend, critique, onUpdate = () => {}, now = Date.now }) {
  const blank = { status: "idle", source: null, startedAt: null, ms: null, input: "", output: null, summary: "", usage: null, cost: null, data: null };
  let cycle = { id, startedAt: now(), ms: null, steps: Object.fromEntries(STEPS.map((key) => [key, { key, ...blank }])), decisions: {} };
  const set = (key, patch) => { cycle = { ...cycle, steps: { ...cycle.steps, [key]: { ...cycle.steps[key], ...patch } } }; onUpdate(cycle); };

  const run = async (key, input, work) => {
    const startedAt = now();
    set(key, { status: "working", startedAt, input });
    try {
      const result = await work();
      set(key, { status: "done", ms: now() - startedAt, cost: costOf(result.usage), ...result });
      return result.output;
    } catch (error) {
      set(key, { status: "error", ms: now() - startedAt, summary: error instanceof Error ? error.message : String(error) });
      throw error;
    }
  };

  try {
    await run("perception", "date de la telefoane și echipă", () => ({ source: "local", output: { zones: snapshot.zones.length }, summary: perceive(snapshot), data: { input: null, output: snapshot } }));

    const forecast = await run("forecast", `${plural(history.length, "snapshot", "snapshot-uri")} · ${upcoming.length ? `seturi curând: ${upcoming.join(", ")}` : "niciun set în 30 min"}`, () => {
      const output = forecastZones(history, snapshot, upcoming);
      return { source: "local", output, summary: output.escalations.length ? `${plural(output.escalations.length, "zonă urcă", "zone urcă")} de nivel` : "nicio escaladare", data: { input: { history, upcoming }, output } };
    });

    const actions = await run("dispatcher", `${plural(snapshot.zones.length, "zonă", "zone")} · ${plural(forecast.escalations.length, "escaladare prognozată", "escaladări prognozate")}`, async () => {
      const payload = { ...snapshot, forecast: forecast.zones };
      try {
        const response = await recommend(payload);
        return { source: response.source === "ai" ? "AI" : "reguli", output: response.actions, usage: response.usage ?? null, summary: plural(response.actions.length, "acțiune", "acțiuni"), data: { input: payload, output: response } };
      } catch (error) {
        const output = localDispatch(snapshot, forecast.zones);
        return { source: "reguli", output, summary: plural(output.length, "acțiune", "acțiuni"), data: { input: payload, output: { error: String(error), actions: output } } };
      }
    });

    await run("critic", plural(actions.length, "acțiune de verificat", "acțiuni de verificat"), async () => {
      if (!actions.length) return { source: "local", output: [], summary: "nimic de verificat", data: { input: { actions }, output: [] } };
      const payload = { snapshot, forecast: forecast.zones, actions };
      try {
        const response = await critique(payload);
        if (!isVerdicts(response.verdicts, actions.length)) throw new Error("verdicte invalide");
        return { source: "AI", output: response.verdicts, usage: response.usage ?? null, summary: verdictSummary(response.verdicts), data: { input: payload, output: response } };
      } catch (error) {
        const output = localCritique(snapshot, forecast.zones, actions);
        return { source: "reguli", output, summary: verdictSummary(output), data: { input: payload, output: { error: String(error), verdicts: output } } };
      }
    });
    cycle = { ...cycle, ms: now() - cycle.startedAt };

    const approved = approvedActions(cycle).length;
    set("human", humanStep({ ...cycle.steps.human, startedAt: now(), input: plural(approved, "acțiune aprobată de Critic", "acțiuni aprobate de Critic"), ms: approved ? null : 0 }, cycle));
  } catch {
    // pasul cu eroare e deja marcat; următorii rămân „în așteptare”
  }
  return cycle;
}

/** Cifrele din bara de sus a tabului Agenți. */
export function pipelineStats(cycles) {
  const done = cycles.filter((c) => c.ms !== null);
  const sum = (pick) => cycles.reduce((n, c) => n + pick(c), 0);
  return {
    runs: done.length,
    avgMs: done.length ? done.reduce((n, c) => n + c.ms, 0) / done.length : null,
    cost: sum((c) => STEPS.reduce((n, key) => n + (c.steps[key].cost ?? 0), 0)),
    proposed: sum((c) => c.steps.dispatcher.output?.length ?? 0),
    critic: sum((c) => approvedActions(c).length),
    human: sum((c) => Object.values(c.decisions).filter((d) => d === "aprobat").length),
  };
}
