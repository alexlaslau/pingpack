// Tabul Agenți: graficul pipeline-ului (Percepție → Prognoză → Dispecer → Critic → Om), cifrele și jurnalul de decizii pe cicluri.
import { useEffect, useState } from "react";
import { BrainCircuit, ChevronRight, Radar, RefreshCw, ShieldCheck, TrendingUp, UserCheck, type LucideIcon } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { approvedActions, escalationLabel, pipelineStats } from "./lib/pipeline.js";
import type { Cycle, Pipeline, Step, StepKey } from "./usePipeline";
import type { HrAction } from "./HrPanel";
import { Button } from "@/components/ui/button";

const NODES: { key: StepKey; name: string; role: string; icon: LucideIcon; ai?: boolean }[] = [
  { key: "perception", name: "Percepție", role: "citește telefoanele și echipa", icon: Radar },
  { key: "forecast", name: "Prognoză", role: "aglomerația peste 10 min", icon: TrendingUp },
  { key: "dispatcher", name: "Dispecer", role: "propune mutări de personal", icon: BrainCircuit, ai: true },
  { key: "critic", name: "Critic", role: "verifică fiecare propunere", icon: ShieldCheck, ai: true },
  { key: "human", name: "Om", role: "organizatorul aprobă", icon: UserCheck },
];
const STATUS: Record<Step["status"], { label: string; className: string }> = {
  idle: { label: "în așteptare", className: "text-faint" },
  working: { label: "lucrează…", className: "text-lime" },
  done: { label: "gata", className: "text-ink" },
  error: { label: "eroare", className: "text-sos" },
};

const seconds = (ms: number | null) => (ms === null ? "—" : `${(ms / 1000).toLocaleString("ro-RO", { maximumFractionDigits: 1 })} s`);
const dollars = (n: number | null) => (n === null ? "—" : `$${n.toLocaleString("en-US", { maximumFractionDigits: 5, minimumFractionDigits: n ? 5 : 2 })}`);
const clock = (at: number) => new Date(at).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const sourceLabel = (step: Step, ai?: boolean) => (!step.source ? null : step.source === "AI" ? "AI · Haiku 5.5" : step.source === "local" ? "Local" : ai ? "Reguli (fără AI)" : "Reguli");
const actionTitle = (a: HrAction) =>
  a.type === "move" ? `Mută ${a.count} ${a.role}: ${a.from} → ${a.to}` : a.type === "call_extra" ? `Cheamă ${a.count} ${a.role} la ${a.to}` : `Trimite ${a.count} ${a.role} în pauză: ${a.from}`;

export function Agents({ pipeline, paused, focusCycle }: { pipeline: Pipeline; paused: boolean; focusCycle: number | null }) {
  const reduce = useReducedMotion();
  const [selected, setSelected] = useState<StepKey | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const current = pipeline.current;
  const stats = pipelineStats(pipeline.cycles);

  useEffect(() => {
    if (focusCycle === null) return;
    setOpen(focusCycle);
    requestAnimationFrame(() => document.getElementById(`cycle-${focusCycle}`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }));
  }, [focusCycle]);

  const pick = (key: StepKey) => {
    setSelected(key);
    if (current) setOpen(current.id);
    requestAnimationFrame(() => document.getElementById(current ? `step-${current.id}-${key}` : "")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" }));
  };

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 p-5">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-lg font-semibold">Agenți</h1>
          <p className="text-sm text-muted-foreground">Cinci pași la fiecare 30 s. Dispecerul propune, Criticul verifică, organizatorul decide.</p>
        </div>
        <Button onClick={pipeline.runNow} disabled={pipeline.running || paused} className="ml-auto bg-lime text-lime-ink hover:bg-lime/90">
          <RefreshCw className={pipeline.running && !reduce ? "animate-spin" : ""} /> Rulează acum
        </Button>
      </div>
      {paused && <p className="rounded-lg border border-line bg-panel px-4 py-2 text-sm text-muted-foreground">Pipeline-ul e oprit cât timp e activă reluarea. Întoarce-te la timp real din graficul de trafic.</p>}

      {/* ---- graficul ---- */}
      <section aria-labelledby="graph-title" className="rounded-xl border border-line bg-panel p-4">
        <h2 id="graph-title" className="sr-only">Pipeline-ul ciclului curent</h2>
        <p aria-live="polite" className="mb-3 text-sm text-muted-foreground">
          {current ? `Ciclul #${current.id} · ${clock(current.startedAt)} · ${current.ms === null ? "rulează" : seconds(current.ms)} · ${NODES.map((n) => `${n.name}: ${current.steps[n.key].summary || STATUS[current.steps[n.key].status].label}`).join(" · ")}` : "Primul ciclu pornește în câteva secunde."}
        </p>
        <div className="relative">
          <ol className="flex flex-col gap-2 pt-5 lg:flex-row lg:items-stretch">
            {NODES.map((node, i) => {
              const step = current?.steps[node.key];
              const status = STATUS[step?.status ?? "idle"];
              const Icon = node.icon;
              const pulse = step?.status === "working" && !reduce;
              return (
                <li key={node.key} className={`relative flex min-w-0 flex-col gap-2 lg:flex-row lg:items-center ${i < NODES.length - 1 ? "lg:flex-[1_1_0] lg:pr-0" : "lg:flex-[1_1_0] lg:max-w-[calc((100%-5rem*4)/5)]"}`}>
                  {node.key === "dispatcher" && (
                    // bucla Criticului: de la mijlocul Dispecerului la mijlocul Criticului
                    <div aria-hidden className="pointer-events-none absolute -top-4 hidden h-4 rounded-t-xl border-x border-t border-dashed border-lime/50 lg:block" style={{ left: "calc((100% - 5rem) / 2)", width: "100%" }}>
                      <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap bg-panel px-1.5 text-[10px] leading-none text-lime">buclă de verificare</span>
                    </div>
                  )}
                  <button
                    onClick={() => pick(node.key)}
                    aria-pressed={selected === node.key}
                    aria-label={`${node.name}: ${status.label}${step?.summary ? `, ${step.summary}` : ""}. Arată pasul în jurnal`}
                    className={`relative flex w-full min-w-0 flex-1 flex-col gap-1 self-stretch rounded-lg border bg-raised p-3 text-left transition-colors hover:border-lime/60 ${selected === node.key ? "border-lime" : "border-line"} ${step?.status === "error" ? "border-sos/70" : ""}`}
                  >
                    {pulse && <span aria-hidden className="absolute inset-0 animate-pulse rounded-lg ring-2 ring-lime/40" />}
                    <span className="flex items-center gap-2">
                      <Icon size={16} className={step?.status === "working" ? "text-lime" : "text-muted-foreground"} aria-hidden />
                      <span className="font-semibold">{node.name}</span>
                    </span>
                    <span className={`text-[11px] font-medium ${status.className}`}>{status.label}</span>
                    <span className="text-xs text-muted-foreground">{node.role}</span>
                    <span className="mt-1 flex flex-wrap gap-1 text-[11px]">
                      {step && sourceLabel(step, node.ai) && <span className={`rounded-full border px-1.5 ${step.source === "AI" ? "border-lime/50 text-lime" : "border-line text-muted-foreground"}`}>{sourceLabel(step, node.ai)}</span>}
                      {step?.ms != null && <span className="rounded-full border border-line px-1.5 text-muted-foreground">{seconds(step.ms)}</span>}
                      {step?.cost != null && <span className="rounded-full border border-line px-1.5 text-muted-foreground">{dollars(step.cost)}</span>}
                    </span>
                  </button>
                  {i < NODES.length - 1 && (
                    <div className="flex shrink-0 items-center gap-1 self-center text-[11px] text-faint lg:w-20 lg:flex-col lg:gap-0">
                      <ChevronRight size={14} className="rotate-90 lg:rotate-0" aria-hidden />
                      <span className="text-center leading-tight">{step?.summary || "…"}</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* ---- cifrele ---- */}
      <ul aria-label="Cifrele pipeline-ului" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["Cicluri", String(stats.runs)],
          ["Timp mediu", seconds(stats.avgMs)],
          ["Cost total AI", dollars(stats.cost)],
          ["Propuse", String(stats.proposed)],
          ["Aprobate de Critic", String(stats.critic)],
          ["Aprobate de om", String(stats.human)],
        ].map(([label, value]) => (
          <li key={label} className="rounded-xl border border-line bg-panel px-4 py-3">
            <span className="block text-xs text-muted-foreground">{label}</span>
            <span className="text-xl font-semibold">{value}</span>
          </li>
        ))}
      </ul>

      {/* ---- jurnalul ---- */}
      <section aria-labelledby="log-title" className="rounded-xl border border-line bg-panel">
        <h2 id="log-title" className="px-4 pb-2 pt-3.5 text-sm font-semibold">Jurnal de decizii <span className="font-normal text-faint">· ultimele {pipeline.cycles.length || 0} cicluri</span></h2>
        <ol className="px-2 pb-2">
          {pipeline.cycles.length ? pipeline.cycles.map((cycle) => (
            <CycleRow key={cycle.id} cycle={cycle} open={open === cycle.id} onToggle={() => setOpen(open === cycle.id ? null : cycle.id)} highlight={cycle.id === current?.id ? selected : null} />
          )) : <li className="px-2 py-2 text-sm text-muted-foreground">Niciun ciclu încă.</li>}
        </ol>
      </section>
    </div>
  );
}

function CycleRow({ cycle, open, onToggle, highlight }: { cycle: Cycle; open: boolean; onToggle: () => void; highlight: StepKey | null }) {
  const [raw, setRaw] = useState(false);
  const verdicts: { verdict: string; reason: string }[] = cycle.steps.critic.output ?? [];
  const actions: HrAction[] = cycle.steps.dispatcher.output ?? [];
  const approved = approvedActions(cycle) as { action: HrAction; index: number }[];
  return (
    <li id={`cycle-${cycle.id}`} className="scroll-mt-4 rounded-lg">
      <button onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-raised">
        <ChevronRight size={14} className={`shrink-0 transition-transform ${open ? "rotate-90" : ""}`} aria-hidden />
        <span className="font-medium">Ciclul #{cycle.id}</span>
        <span className="text-muted-foreground">· {clock(cycle.startedAt)} · {cycle.ms === null ? "rulează" : seconds(cycle.ms)}</span>
        <span className="ml-auto truncate text-xs text-faint">{cycle.steps.dispatcher.summary} · {cycle.steps.critic.summary || "…"}</span>
      </button>
      {open && (
        <div className="mb-2 flex flex-col gap-2 px-2 pb-2 pl-7">
          {NODES.map((node) => {
            const step = cycle.steps[node.key];
            return (
              <div key={node.key} id={`step-${cycle.id}-${node.key}`} className={`scroll-mt-4 rounded-lg border bg-raised px-3 py-2 ${highlight === node.key ? "border-lime" : "border-transparent"}`}>
                <p className="flex flex-wrap items-baseline gap-2 text-sm">
                  <span className="font-semibold">{node.name}</span>
                  <span className={`text-[11px] ${STATUS[step.status].className}`}>{STATUS[step.status].label}</span>
                  {sourceLabel(step, node.ai) && <span className="text-[11px] text-muted-foreground">{sourceLabel(step, node.ai)}</span>}
                  <span className="ml-auto text-[11px] text-faint">{seconds(step.ms)}{step.cost != null ? ` · ${dollars(step.cost)}` : ""}{step.usage ? ` · ${step.usage.input_tokens}+${step.usage.output_tokens} tokeni` : ""}</span>
                </p>
                <p className="text-xs text-muted-foreground"><span className="text-faint">A primit:</span> {step.input || "—"}</p>
                <p className="text-xs"><span className="text-faint">A decis:</span> {step.summary || "—"}</p>
                {node.key === "forecast" && step.output?.escalations?.length > 0 && (
                  <ul className="mt-1 list-disc pl-4 text-xs text-risk">{step.output.escalations.map((e: { name: string; from: string; to: string }) => <li key={e.name}>{escalationLabel(e)}</li>)}</ul>
                )}
                {node.key === "dispatcher" && actions.length > 0 && (
                  <ul className="mt-1 flex flex-col gap-1 text-xs">
                    {actions.map((a, i) => {
                      const v = verdicts[i];
                      const out = v?.verdict === "respins";
                      return (
                        <li key={i}>
                          <span className={out ? "text-faint line-through" : ""}>{actionTitle(a)}</span>
                          {out && <span className="ml-2 rounded border border-sos/60 px-1 text-[10px] text-sos">Respins de Critic</span>}
                          <span className="block text-muted-foreground">De ce: {a.reason}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {node.key === "critic" && verdicts.length > 0 && (
                  <ul className="mt-1 flex flex-col gap-1 text-xs">
                    {verdicts.map((v, i) => (
                      <li key={i} className={v.verdict === "respins" ? "text-sos" : "text-ink"}>
                        #{i + 1} {v.verdict === "respins" ? "respins" : "aprobat"}: <span className="text-muted-foreground">{v.reason}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {node.key === "human" && approved.length > 0 && (
                  <ul className="mt-1 flex flex-col gap-0.5 text-xs">
                    {approved.map(({ action, index }) => (
                      <li key={index}>
                        {actionTitle(action)}: <span className={cycle.decisions[index] === "aprobat" ? "text-lime" : cycle.decisions[index] === "respins" ? "text-sos" : "text-faint"}>{cycle.decisions[index] ?? "așteaptă"}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
          <Button variant="ghost" size="sm" onClick={() => setRaw(!raw)} aria-pressed={raw} className="h-7 self-start px-2 text-xs">{raw ? "Ascunde datele brute" : "Date brute"}</Button>
          {raw && <pre className="max-h-96 overflow-auto rounded-lg bg-ground p-3 text-[11px] leading-snug text-muted-foreground">{JSON.stringify(Object.fromEntries(Object.entries(cycle.steps).map(([k, s]) => [k, s.data ?? s.output])), null, 2)}</pre>}
        </div>
      )}
    </li>
  );
}
