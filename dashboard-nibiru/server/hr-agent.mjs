// Dispecer HR: primește snapshot-ul de personal din dashboard și întoarce acțiuni de la Claude, validate pe cifre; altfel regulile.
// Tot aici: chatul de analiză (POST /analytics/chat), care răspunde doar din rezumatul JSON trimis de ecranul Analiză,
// și raportul de final de zi (POST /analytics/report), care povestește cifrele calculate deja în dashboard.
import { createServer } from "node:http";
import Anthropic from "@anthropic-ai/sdk";
import { ROLES, PRIORITIES, ruleRecommendations, validateActions } from "../src/lib/staff.js";

const PORT = 8788;
const TIMEOUT_MS = 20000;
const MAX_BODY = 200_000;
const MODEL = "claude-haiku-5-5";

const SYSTEM = `Ești dispecerul de personal (HR) al unui festival. Primești în JSON zonele festivalului: oameni (crowd), nivelul de aglomerație (Liber, Aglomerat, Risc, Pericol), SOS-uri deschise și, pe fiecare rol, agenți alocați (assigned), liberi de mutat (free) și necesari (needed).
Reguli:
- Folosește doar cifrele din snapshot. Nu inventa zone, roluri sau oameni. "from" și "to" sunt exact nume de zone din snapshot.
- Surplusul unei zone pe un rol este min(free, assigned - needed); deficitul este needed - assigned. "count" nu depășește surplusul zonei sursă (pentru move și send_break) și nici deficitul zonei țintă (pentru move și call_extra), socotind și acțiunile tale anterioare.
- Întâi zonele cu SOS, apoi cele în "Pericol" și "Risc".
- Preferă "move" (mută surplusul) în locul lui "call_extra" (cheamă oameni în plus). "call_extra" doar când nu există surplus pe acel rol.
- "send_break" doar pentru agenți din zone goale sau cu surplus clar.
- La call_extra pune "from": "", la send_break pune "to": "".
- priority: "urgent" pentru SOS sau Pericol, "mare" pentru Risc sau deficit mare, altfel "normal".
- reason: o singură propoziție în română, cu diacritice, care citează cifrele.
- Dacă primești "forecast" (prognoza la 10 min pe zone: forecastCrowd, forecastLevel, boosted = set care începe curând), tratează zonele care urcă la "Risc" sau "Pericol" ca și cum ar fi deja acolo și nu lua oameni din ele.
- Cel mult 5 acțiuni. Dacă nu e nimic de făcut, întoarce lista goală.`;

const SCHEMA = {
  type: "object",
  properties: {
    actions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["move", "call_extra", "send_break"] },
          role: { type: "string", enum: Object.keys(ROLES) },
          count: { type: "integer" },
          from: { type: "string" },
          to: { type: "string" },
          priority: { type: "string", enum: PRIORITIES },
          reason: { type: "string" },
        },
        required: ["type", "role", "count", "from", "to", "priority", "reason"],
        additionalProperties: false,
      },
    },
  },
  required: ["actions"],
  additionalProperties: false,
};

let client;

async function askClaude(snapshot) {
  client ??= new Anthropic();
  const response = await client.messages.create(
    {
      model: MODEL,
      max_tokens: 4000,
      system: SYSTEM,
      messages: [{ role: "user", content: JSON.stringify(snapshot) }],
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
    },
    { timeout: TIMEOUT_MS, maxRetries: 0 },
  );
  if (response.stop_reason !== "end_turn") throw new Error(`stop_reason ${response.stop_reason}`);
  const text = response.content.find((block) => block.type === "text")?.text ?? "";
  return { actions: validateActions(JSON.parse(text).actions, snapshot), usage: usageOf(response) };
}

const usageOf = (response) => ({ input_tokens: response.usage.input_tokens, output_tokens: response.usage.output_tokens });

async function recommend(snapshot) {
  const started = Date.now();
  try {
    const { actions, usage } = await askClaude(snapshot);
    return { source: "ai", actions, usage, ms: Date.now() - started };
  } catch (error) {
    console.warn(`AI indisponibil, folosesc regulile: ${error.message}`);
    return { source: "rules", actions: ruleRecommendations(snapshot), usage: null, ms: null };
  }
}

const CRITIC_SYSTEM = `Ești criticul dispecerului de personal al unui festival. Primești în JSON "snapshot" (zonele cu oameni, nivel, SOS și, pe rol, assigned / free / needed), "forecast" (prognoza la 10 min pe zone) și "actions" (acțiunile propuse de dispecer, în ordine).
Verifici fiecare acțiune, în ordine, și dai verdictul "aprobat" sau "respins".
Respingi:
- mutările (move, send_break) dintr-o zonă cu SOS deschis;
- mutările dintr-o zonă cu forecastLevel "Risc" sau "Pericol";
- mutările mai mari decât surplusul zonei sursă pe acel rol, min(free, assigned - needed), socotind și acțiunile aprobate înainte;
- acțiunile cu zone care nu există în snapshot.
Altfel aprobi. "call_extra" nu slăbește nicio zonă.
Pentru fiecare acțiune: index (poziția în "actions", de la 0), verdict și reason: o propoziție în română, cu diacritice, care citează cifrele.`;

const CRITIC_SCHEMA = {
  type: "object",
  properties: {
    verdicts: {
      type: "array",
      items: {
        type: "object",
        properties: { index: { type: "integer" }, verdict: { type: "string", enum: ["aprobat", "respins"] }, reason: { type: "string" } },
        required: ["index", "verdict", "reason"],
        additionalProperties: false,
      },
    },
  },
  required: ["verdicts"],
  additionalProperties: false,
};

async function critique({ snapshot, forecast, actions }) {
  client ??= new Anthropic();
  const started = Date.now();
  const response = await client.messages.create(
    {
      model: MODEL,
      max_tokens: 4000,
      system: CRITIC_SYSTEM,
      messages: [{ role: "user", content: JSON.stringify({ snapshot, forecast, actions }) }],
      output_config: { effort: "low", format: { type: "json_schema", schema: CRITIC_SCHEMA } },
    },
    { timeout: TIMEOUT_MS, maxRetries: 0 },
  );
  if (response.stop_reason !== "end_turn") throw new Error(`stop_reason ${response.stop_reason}`);
  const text = response.content.find((block) => block.type === "text")?.text ?? "";
  const byIndex = new Map(JSON.parse(text).verdicts.map((v) => [v.index, v]));
  // câte un verdict pe fiecare acțiune, în ordine; dacă lipsește unul, clientul trece pe criticul local
  const verdicts = actions.map((_, index) => byIndex.get(index));
  if (verdicts.some((v) => !v || !v.reason?.trim())) throw new Error("verdicte incomplete");
  return { verdicts: verdicts.map(({ index, verdict, reason }) => ({ index, verdict, reason: reason.trim() })), usage: usageOf(response), ms: Date.now() - started };
}

const isAction = (a) => ["move", "call_extra", "send_break"].includes(a?.type) && a.role in ROLES && Number.isInteger(a.count) && typeof a.from === "string" && typeof a.to === "string";
const isForecast = (value) => value === undefined || (Array.isArray(value) && value.every((f) => typeof f?.name === "string" && typeof f.forecastCrowd === "number" && typeof f.forecastLevel === "string"));
const isCritique = (value) => isSnapshot(value?.snapshot) && isForecast(value.forecast) && Array.isArray(value.actions) && value.actions.length > 0 && value.actions.length <= 10 && value.actions.every(isAction);

const CHAT_SYSTEM = `Ești asistentul de analiză al organizatorului unui festival. Răspunzi în română, cu diacritice.
Reguli:
- Răspunde DOAR din datele JSON de mai jos. Nu inventa locuri, sponsori, ore sau cifre.
- Cifrele sunt estimări din date simulate; spune asta când contează.
- Dacă datele nu conțin răspunsul, spune simplu că nu ai acea informație și sugerează ce poți răspunde (vârfuri pe zile și ore, locuri aglomerate, vizite pe tip de loc, timp mediu stat, sponsori).
- Răspunsuri scurte: 2–5 propoziții sau o listă scurtă. Text simplu, fără titluri sau tabele markdown.
- Scrie numerele în format românesc (ex. 12.400, 3,5) și orele ca 21:30.`;

const MAX_MESSAGES = 20;
const MAX_CHARS = 2000;
const NO_AI = "Asistentul AI nu e disponibil acum.";

async function answerChat(context, messages) {
  client ??= new Anthropic();
  const response = await client.messages.create(
    {
      model: MODEL,
      max_tokens: 1500,
      system: `${CHAT_SYSTEM}\n\nDate:\n${JSON.stringify(context)}`,
      messages,
      output_config: { effort: "low" },
    },
    { timeout: TIMEOUT_MS, maxRetries: 0 },
  );
  const text = response.content.filter((block) => block.type === "text").map((block) => block.text).join("").trim();
  if (!text) throw new Error(`fără text, stop_reason ${response.stop_reason}`);
  return text;
}

const isChat = (value) =>
  value?.context !== null && typeof value?.context === "object" &&
  Array.isArray(value.messages) && value.messages.length > 0 && value.messages.length <= MAX_MESSAGES &&
  value.messages.every((m) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string" && m.content.trim() && m.content.length <= MAX_CHARS) &&
  value.messages.at(-1).role === "user";

const REPORT_SYSTEM = `Ești analistul unui festival și scrii raportul de final de zi pentru organizator, "Ziua N în 30 de secunde". Scrii în română, cu diacritice.
Reguli:
- Folosește DOAR cifrele și numele din JSON. Nu inventa locuri, ore, incidente sau cifre. Dacă "incidente.sos" e null, spune că nu există incidente înregistrate pentru ziua respectivă.
- Cifrele sunt estimări din date simulate.
- 4–6 paragrafe scurte, text simplu, fără titluri, liste sau markdown: vârful zilei, locurile de top, tiparele care se repetă, incidente și deciziile agenților, ziua de mâine, apoi recomandările din "recomandari" spuse pe scurt.
- Numere în format românesc (12.400) și ore ca 21:30.`;

async function writeReport(report) {
  client ??= new Anthropic();
  const response = await client.messages.create(
    {
      model: MODEL,
      max_tokens: 1500,
      system: REPORT_SYSTEM,
      messages: [{ role: "user", content: JSON.stringify(report) }],
      output_config: { effort: "low" },
    },
    { timeout: TIMEOUT_MS, maxRetries: 0 },
  );
  const text = response.content.filter((block) => block.type === "text").map((block) => block.text).join("").trim();
  if (!text) throw new Error(`fără text, stop_reason ${response.stop_reason}`);
  return { text, usage: usageOf(response) };
}

const isReport = (value) =>
  value?.report !== null && typeof value?.report === "object" && !Array.isArray(value.report) &&
  typeof value.report.zi === "string" && Array.isArray(value.report.recomandari) && JSON.stringify(value.report).length <= 20_000;

const isSnapshot = (value) =>
  Array.isArray(value?.zones) && value.zones.every((zone) => typeof zone?.name === "string" && typeof zone.crowd === "number" && typeof zone.sos === "number" && typeof zone.level === "string" && zone.roles && Object.keys(ROLES).every((role) => ["assigned", "free", "needed"].every((key) => Number.isInteger(zone.roles[role]?.[key]))));

createServer(async (req, res) => {
  const origin = req.headers.origin ?? "";
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }
  const reply = (status, body) => { res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" }); res.end(JSON.stringify(body)); };
  if (req.method === "OPTIONS") return res.writeHead(204).end();
  if (req.method !== "POST" || !["/hr/recommend", "/hr/critique", "/analytics/chat", "/analytics/report"].includes(req.url)) return reply(404, { error: "POST /hr/recommend, /hr/critique, /analytics/chat sau /analytics/report" });

  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > MAX_BODY) return reply(413, { error: "cerere prea mare" });
  }
  let input;
  try { input = JSON.parse(body); } catch { return reply(400, { error: "JSON invalid" }); }

  if (req.url === "/analytics/chat") {
    if (!isChat(input)) return reply(400, { error: "conversație invalidă" });
    try {
      return reply(200, { answer: await answerChat(input.context, input.messages.map(({ role, content }) => ({ role, content }))) });
    } catch (error) {
      console.warn(`Chat analiză indisponibil: ${error.message}`);
      return reply(503, { error: NO_AI });
    }
  }

  if (req.url === "/analytics/report") {
    if (!isReport(input)) return reply(400, { error: "raport invalid" });
    try {
      return reply(200, await writeReport(input.report));
    } catch (error) {
      console.warn(`Raportul AI indisponibil: ${error.message}`);
      return reply(503, { error: NO_AI });
    }
  }

  if (req.url === "/hr/critique") {
    if (!isCritique(input)) return reply(400, { error: "critică invalidă" });
    try {
      return reply(200, await critique(input));
    } catch (error) {
      console.warn(`Criticul AI indisponibil: ${error.message}`);
      return reply(503, { error: NO_AI });
    }
  }

  if (!isSnapshot(input) || !isForecast(input.forecast)) return reply(400, { error: "snapshot invalid" });
  reply(200, await recommend(input));
}).listen(PORT, () => console.log(`Agent HR, critic, chat și raport analiză pe http://localhost:${PORT} (${MODEL})`));
