// Pipeline-ul de agenți, rulat o singură dată în App: un ciclu la 30 s și la „Rulează acum”, oprit cât timp e activă reluarea.
import { useCallback, useEffect, useRef, useState } from "react";
import { decide, festivalMinute, remember, runCycle, upcomingStages } from "./lib/pipeline.js";
import { program } from "./lib/history.js";
import type { staffingSnapshot } from "./lib/staff.js";
import type { HrAction } from "./HrPanel";
import type { Point } from "./kinds";

const SERVER = "http://localhost:8788";
const EVERY_MS = 30_000;
const FIRST_MS = 6_000; // primele poziții ajung în câteva secunde; înainte toate zonele par goale
const REQUEST_MS = 25_000;
const KEEP = 20;
// pipeline.js e JS fără tipuri; TS deduce `onUpdate = () => {}` din valoarea implicită
const run = runCycle as unknown as (args: Record<string, unknown>) => Promise<Cycle>;

type Snapshot = ReturnType<typeof staffingSnapshot>;
export type StepKey = "perception" | "forecast" | "dispatcher" | "critic" | "human";
export type Step = {
  key: StepKey;
  status: "idle" | "working" | "done" | "error";
  source: string | null;
  startedAt: number | null;
  ms: number | null;
  input: string;
  output: any;
  summary: string;
  usage: { input_tokens: number; output_tokens: number } | null;
  cost: number | null;
  data: unknown;
};
export type Cycle = { id: number; startedAt: number; ms: number | null; steps: Record<StepKey, Step>; decisions: Record<number, "aprobat" | "respins"> };

async function post(path: string, body: unknown) {
  const response = await fetch(`${SERVER}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(REQUEST_MS) });
  if (!response.ok) throw new Error(`server ${response.status}`);
  return response.json();
}

export function usePipeline({ snapshot, points, day, paused }: { snapshot: Snapshot; points: Point[]; day: number; paused: boolean }) {
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [running, setRunning] = useState(false);
  const latest = useRef({ snapshot, points, day });
  latest.current = { snapshot, points, day };
  const history = useRef<ReturnType<typeof remember>>([]);
  const busy = useRef(false);
  const nextId = useRef(1);

  const put = (cycle: Cycle) => setCycles((list) => [cycle, ...list.filter((c) => c.id !== cycle.id)].slice(0, KEEP));

  const runNow = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setRunning(true);
    const { snapshot, points, day } = latest.current;
    history.current = remember(history.current, snapshot, Date.now());
    const names = new Map(points.map((p) => [p.id, p.name]));
    const sets = program(points, day).map((set: { pointId: string; start: number }) => ({ ...set, name: names.get(set.pointId) }));
    try {
      await run({
        id: nextId.current++,
        snapshot,
        history: history.current,
        upcoming: upcomingStages(sets, festivalMinute(new Date())),
        recommend: (payload: unknown) => post("/hr/recommend", payload),
        critique: (payload: unknown) => post("/hr/critique", payload),
        onUpdate: (cycle: Cycle) => put(cycle),
      });
    } finally {
      busy.current = false;
      setRunning(false);
    }
  }, []);

  useEffect(() => {
    if (paused) return;
    const first = setTimeout(runNow, FIRST_MS);
    const timer = setInterval(runNow, EVERY_MS);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, [paused, runNow]);

  const decideOn = useCallback((id: number, index: number, decision: "aprobat" | "respins") => {
    setCycles((list) => list.map((c) => (c.id === id ? (decide(c, index, decision) as Cycle) : c)));
  }, []);

  return { cycles, current: cycles[0] ?? null, running, runNow, decide: decideOn };
}

export type Pipeline = ReturnType<typeof usePipeline>;
export type { HrAction };
