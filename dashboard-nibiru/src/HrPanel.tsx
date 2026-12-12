import { ArrowRightLeft, Check, Coffee, Eye, RefreshCw, ShieldCheck, UserPlus, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ROLES, type staffingSnapshot } from "./lib/staff.js";
import { approvedActions } from "./lib/pipeline.js";
import type { Pipeline } from "./usePipeline";
import { Button } from "@/components/ui/button";

export type HrAction = { type: "move" | "call_extra" | "send_break"; role: keyof typeof ROLES; count: number; from: string; to: string; priority: "urgent" | "mare" | "normal"; reason: string };
type Snapshot = ReturnType<typeof staffingSnapshot>;

const ICONS = { move: ArrowRightLeft, call_extra: UserPlus, send_break: Coffee };
const PRIORITY = {
  urgent: { label: "Urgent", className: "border-sos/70 text-sos" },
  mare: { label: "Mare", className: "border-risk/70 text-risk" },
  normal: { label: "Normal", className: "border-line text-muted-foreground" },
};

const title = (a: HrAction) =>
  a.type === "move" ? `Mută ${a.count} ${a.role}: ${a.from} → ${a.to}` : a.type === "call_extra" ? `Cheamă ${a.count} ${a.role} la ${a.to}` : `Trimite ${a.count} ${a.role} în pauză: ${a.from}`;
const keyOf = (a: HrAction) => `${a.type}|${a.role}|${a.from}|${a.to}`;

type Props = { snapshot: Snapshot; paused: boolean; pipeline: Pipeline; onApprove: (action: HrAction) => void; onReasoning: (cycleId: number) => void };

/** Acțiunile Dispecerului aprobate de Critic în ultimul ciclu verificat; omul le aprobă sau le respinge. AI-ul nu se cheamă de aici, ci din pipeline. */
export function HrPanel({ snapshot, paused, pipeline, onApprove, onReasoning }: Props) {
  const reduce = useReducedMotion();
  const cycle = pipeline.cycles.find((c) => c.steps.critic.status === "done") ?? null;
  const pending = cycle ? (approvedActions(cycle) as { action: HrAction; index: number }[]).filter(({ index }) => !cycle.decisions[index]) : [];
  const source = cycle?.steps.dispatcher.source;
  const rejected = cycle ? (cycle.steps.critic.output ?? []).filter((v: { verdict: string }) => v.verdict === "respins").length : 0;
  const choose = (index: number, action: HrAction, decision: "aprobat" | "respins") => {
    if (!cycle) return;
    if (decision === "aprobat") onApprove(action);
    pipeline.decide(cycle.id, index, decision);
  };
  const totals = Object.keys(ROLES).map((role) => {
    const sum = (key: "assigned" | "needed") => snapshot.zones.reduce((n: number, zone: Snapshot["zones"][number]) => n + zone.roles[role as keyof typeof ROLES][key], 0);
    return { role, assigned: sum("assigned"), needed: sum("needed") };
  });

  return (
    <section aria-labelledby="hr-title" className="flex h-96 min-h-24 shrink-0 resize-y flex-col overflow-hidden rounded-xl border border-line bg-panel">
      <h2 id="hr-title" className="flex items-center gap-2 px-4 pb-2 pt-3.5 text-sm font-semibold">
        Recomandări HR
        {source && (
          <span className="rounded-full border border-line px-2 text-[11px] font-medium text-muted-foreground" title={source === "AI" ? "Recomandări de la Claude, verificate pe cifre și de Critic" : "Recomandări din reguli fixe (agentul AI nu răspunde)"}>
            {source === "AI" ? "AI" : "Reguli"}
          </span>
        )}
        {cycle && <span className="text-[11px] font-normal text-faint">Ciclul #{cycle.id}{rejected ? ` · ${rejected} respins${rejected === 1 ? "ă" : "e"} de Critic` : ""}</span>}
        <Button variant="ghost" size="sm" onClick={pipeline.runNow} disabled={pipeline.running || paused} className="ml-auto h-7 px-2 text-xs">
          <RefreshCw className={pipeline.running && !reduce ? "animate-spin" : ""} /> Rulează acum
        </Button>
      </h2>
      <ul aria-label="Personal pe rol, alocați din necesari" className="grid grid-cols-4 gap-1 px-4 pb-2 text-xs">
        {totals.map(({ role, assigned, needed }) => (
          <li key={role} className="min-w-0">
            <span className="block truncate text-faint">{role}</span>
            <span className={assigned < needed ? "font-semibold text-risk" : "font-semibold"}>{assigned}</span>
            <span className="text-faint"> / {needed}</span>
          </li>
        ))}
      </ul>
      <ol aria-live="polite" className="min-h-0 overflow-y-auto px-2 pb-2">
        <AnimatePresence initial={false}>
          {pending.length && cycle ? pending.map(({ action, index }) => {
            const Icon = ICONS[action.type];
            const priority = PRIORITY[action.priority];
            return (
              <motion.li key={`${cycle.id}|${keyOf(action)}`} layout={!reduce} initial={reduce ? false : { opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, x: 12 }} transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }} className="mb-1.5 flex gap-3 rounded-lg bg-raised px-3 py-2.5">
                <Icon size={16} className="mt-0.5 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="flex items-start gap-2 text-sm font-medium">
                    <span className="min-w-0 flex-1">{title(action)}</span>
                    <span className="flex shrink-0 items-center gap-0.5 rounded-md border border-lime/50 px-1.5 text-[11px] font-semibold text-lime" title="Verificată de agentul Critic"><ShieldCheck size={11} aria-hidden /> Critic</span>
                    <span className={`shrink-0 rounded-md border px-1.5 text-[11px] font-semibold ${priority.className}`}>{priority.label}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{action.reason}</p>
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" onClick={() => choose(index, action, "aprobat")} aria-label={`Aprobă: ${title(action)}`} className="h-7 bg-lime px-2.5 text-xs text-lime-ink hover:bg-lime/90"><Check /> Aprobă</Button>
                    <Button size="sm" variant="outline" onClick={() => choose(index, action, "respins")} aria-label={`Respinge: ${title(action)}`} className="h-7 px-2.5 text-xs"><X /> Respinge</Button>
                    <Button size="sm" variant="ghost" onClick={() => onReasoning(cycle.id)} className="ml-auto h-7 px-2 text-xs text-muted-foreground"><Eye /> Vezi raționamentul</Button>
                  </div>
                </div>
              </motion.li>
            );
          }) : (
            <li className="px-2 py-2 text-sm text-muted-foreground">
              {paused ? "Recomandările merg doar în timp real." : cycle ? "Nimic de decis acum. Personalul acoperă aglomerația sau Criticul a respins propunerile." : "Agenții analizează aglomerația curentă…"}
            </li>
          )}
        </AnimatePresence>
      </ol>
    </section>
  );
}
