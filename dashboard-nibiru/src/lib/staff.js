// Personalul festivalului (simulat) și ce trebuie mutat unde, după aglomerație și SOS. Fără DOM, ca să se poată testa.
import { KINDS } from "./points.js";
import { distanceMeters, levelOf } from "./heat.js";

// Oameni per agent, potriviți pe scara simulării (≈20.000 de oameni, 25 de agenți), și unde e nevoie de fiecare rol.
export const ROLES = {
  pază: { perAgent: 1000, kinds: ["stage", "entrance", "bar"] },
  medical: { perAgent: 3000, kinds: ["medical", "stage"] },
  bar: { perAgent: 800, kinds: ["bar"] },
  curățenie: { perAgent: 1000, kinds: ["wc", "food"] },
};
// Un SOS deschis cere în plus un agent de pază și unul medical în zona lui.
const SOS_ROLES = ["pază", "medical"];
export const BREAK_MS = 15 * 60 * 1000;
export const PRIORITIES = ["urgent", "mare", "normal"];
const SEVERITY = { Liber: 0, Aglomerat: 1, Risc: 2, Pericol: 3 };
const WHO = { pază: "agenți de pază", medical: "medici", bar: "barmani", curățenie: "oameni de curățenie" };

const ROSTER = [
  ["Andrei", "pază", "Scena A"], ["Mihai", "pază", "Scena A"], ["Ioana", "pază", "Scena B"], ["Radu", "pază", "Scena B"],
  ["Elena", "pază", "Scena D"], ["Vlad", "pază", "Intrare Nord"], ["Cristina", "pază", "Intrare Nord"], ["Bogdan", "pază", "Intrare Sud"],
  ["Sorin", "pază", "Bar Central"], ["Alina", "pază", "Bar VIP"],
  ["Dr. Popa", "medical", "Medical"], ["Dr. Stan", "medical", "Medical"], ["Ana", "medical", "Scena A"], ["Paul", "medical", "Scena B"],
  ["Irina", "bar", "Bar C"], ["Dan", "bar", "Bar F"], ["Maria", "bar", "Bar Nord"], ["Tudor", "bar", "Bar Lidl"],
  ["Larisa", "bar", "Bar Central"], ["George", "bar", "Bar J"], ["Oana", "bar", "Bar VIP"],
  ["Victor", "curățenie", "WC Vest"], ["Diana", "curățenie", "WC Nord"], ["Florin", "curățenie", "WC Scena A"], ["Raluca", "curățenie", "Food court central"],
];

/** Echipa de start, pusă pe punctele cu numele din ROSTER (cele lipsă de pe hartă sunt sărite). */
export function makeStaff(points) {
  return ROSTER.flatMap(([name, role, place], index) => {
    const point = points.find((p) => p.name === place);
    return point ? [{ id: `staff-${index}`, name, role, pointId: point.id, free: true }] : [];
  });
}

const onBreak = (agent, now) => agent.breakUntil > now;
const isFree = (agent, now) => !onBreak(agent, now) && (agent.free || agent.breakUntil <= now);
export const spareOf = ({ assigned, free, needed }) => Math.max(0, Math.min(free, assigned - needed));
export const deficitOf = ({ assigned, needed }) => Math.max(0, needed - assigned);

/** Fiecare punct e o zonă: oameni, nivel, SOS deschise și, pe rol, alocați / liberi / necesari. */
export function staffingSnapshot({ points, crowd, staff, sos, now = Date.now() }) {
  const sosAt = new Map();
  for (const alert of sos ?? []) {
    let best = null;
    for (const point of points) {
      const distance = distanceMeters(alert, point);
      if (!best || distance < best.distance) best = { point, distance };
    }
    if (best) sosAt.set(best.point.id, (sosAt.get(best.point.id) ?? 0) + 1);
  }
  return {
    zones: points.map((point) => {
      const people = Math.round(crowd[point.id] ?? 0);
      const open = sosAt.get(point.id) ?? 0;
      const here = staff.filter((agent) => agent.pointId === point.id && !onBreak(agent, now));
      const roles = Object.fromEntries(
        Object.entries(ROLES).map(([role, { perAgent, kinds }]) => {
          const ofRole = here.filter((agent) => agent.role === role);
          const needed = (kinds.includes(point.kind) ? Math.ceil(people / perAgent) : 0) + (SOS_ROLES.includes(role) ? open : 0);
          return [role, { assigned: ofRole.length, free: ofRole.filter((agent) => isFree(agent, now)).length, needed }];
        }),
      );
      const radius = KINDS[point.kind]?.radius ?? 15;
      return { name: point.name, kind: point.kind, crowd: people, level: levelOf(people / (Math.PI * radius * radius)).label, sos: open, roles };
    }),
  };
}

const priorityOf = (zone, deficit) => (zone.sos > 0 || zone.level === "Pericol" ? "urgent" : zone.level === "Risc" || deficit >= 2 ? "mare" : "normal");
const byPriority = (a, b) => PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority);
const why = (zone, role) =>
  `${zone.name} are ${zone.sos ? `${zone.sos} SOS deschis${zone.sos > 1 ? "e" : ""} și ` : ""}${zone.crowd} oameni, cu ${zone.roles[role].assigned} din ${zone.roles[role].needed} ${WHO[role]} necesari.`;

/** Recomandări deterministe, când nu răspunde AI-ul: întâi mută surplusul, apoi cheamă extra, apoi pauze în zonele goale. */
export function ruleRecommendations(snapshot, max = 5) {
  const actions = [];
  const rank = (zone) => zone.sos * 10 + SEVERITY[zone.level];
  for (const role of Object.keys(ROLES)) {
    const pool = snapshot.zones.map((zone) => ({ zone, spare: spareOf(zone.roles[role]) })).filter((s) => s.spare > 0);
    const targets = snapshot.zones.filter((zone) => deficitOf(zone.roles[role]) > 0)
      .sort((a, b) => rank(b) - rank(a) || deficitOf(b.roles[role]) - deficitOf(a.roles[role]));
    for (const zone of targets) {
      let need = deficitOf(zone.roles[role]);
      const priority = priorityOf(zone, need);
      for (const source of pool.sort((a, b) => b.spare - a.spare)) {
        const count = Math.min(need, source.spare);
        if (!count) continue;
        source.spare -= count;
        need -= count;
        actions.push({ type: "move", role, count, from: source.zone.name, to: zone.name, priority, reason: `${why(zone, role)} La ${source.zone.name} sunt ${WHO[role]} în plus.` });
      }
      if (need) actions.push({ type: "call_extra", role, count: need, from: "", to: zone.name, priority, reason: `${why(zone, role)} Nu mai sunt ${WHO[role]} liberi în alte zone.` });
    }
    for (const source of pool) {
      if (source.zone.crowd === 0 && source.spare > 0) {
        actions.push({ type: "send_break", role, count: source.spare, from: source.zone.name, to: "", priority: "normal", reason: `${source.zone.name} e goală acum, așa că ${source.spare} ${WHO[role]} pot lua pauză.` });
      }
    }
  }
  return actions.sort(byPriority).slice(0, max);
}

/** Păstrează doar acțiunile pe care cifrele din snapshot le permit, în ordine, fără să numere de două ori același om. */
export function validateActions(actions, snapshot, max = 5) {
  const left = new Map(snapshot.zones.map((zone) => [zone.name, Object.fromEntries(
    Object.entries(zone.roles).map(([role, numbers]) => [role, { spare: spareOf(numbers), deficit: deficitOf(numbers) }]),
  )]));
  const valid = [];
  for (const action of Array.isArray(actions) ? actions : []) {
    const { type, role, count, priority, reason } = action ?? {};
    if (!ROLES[role] || !Number.isInteger(count) || count < 1 || !PRIORITIES.includes(priority) || typeof reason !== "string" || !reason.trim()) continue;
    const from = left.get(action.from)?.[role];
    const to = left.get(action.to)?.[role];
    if (type === "move" && from && to && action.from !== action.to && from.spare >= count && to.deficit >= count) {
      from.spare -= count;
      to.deficit -= count;
    } else if (type === "call_extra" && to && to.deficit >= count) {
      to.deficit -= count;
    } else if (type === "send_break" && from && from.spare >= count) {
      from.spare -= count;
    } else continue;
    valid.push({ type, role, count, from: type === "call_extra" ? "" : action.from, to: type === "send_break" ? "" : action.to, priority, reason: reason.trim() });
    if (valid.length === max) break;
  }
  return valid;
}

/** Echipa după o acțiune aprobată: mutații își schimbă punctul, cei în pauză lipsesc BREAK_MS, extra-ii se adaugă. */
export function applyAction(staff, action, points, now = Date.now()) {
  const idOf = (name) => points.find((p) => p.name === name)?.id;
  if (action.type === "call_extra") {
    const pointId = idOf(action.to);
    if (!pointId) return staff;
    return [...staff, ...Array.from({ length: action.count }, (_, i) => ({ id: `extra-${now}-${i}`, name: `Extra ${i + 1}`, role: action.role, pointId, free: true }))];
  }
  const from = idOf(action.from);
  const to = idOf(action.to);
  if (!from || (action.type === "move" && !to)) return staff;
  let left = action.count;
  return staff.map((agent) => {
    if (!left || agent.role !== action.role || agent.pointId !== from || !isFree(agent, now)) return agent;
    left -= 1;
    return action.type === "move" ? { ...agent, pointId: to, free: true, breakUntil: undefined } : { ...agent, free: false, breakUntil: now + BREAK_MS };
  });
}
