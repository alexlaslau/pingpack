// „Ziua N în 30 de secunde”: cifrele vin din dayReport.js, textul de la serverul AI sau, fără server, din șablonul local.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FileDown } from "lucide-react";
import { reportText, type dayReport } from "./lib/dayReport.js";
import { DAYS } from "./lib/history.js";
import { number } from "./kinds";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const ENDPOINT = "http://localhost:8788/analytics/report";
const REQUEST_MS = 25_000;

type Report = ReturnType<typeof dayReport>;
type Story = { text: string; source: "ai" | "local" } | null;

export function DayReportDialog({ open, onOpenChange, day, onDay, report }: { open: boolean; onOpenChange: (open: boolean) => void; day: number; onDay: (day: number) => void; report: Report }) {
  const [story, setStory] = useState<Story>(null);
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    if (!open) return;
    let current = true;
    setStory(null);
    // fără server, cu 503 sau după timeout: același conținut din șablonul local
    fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ report }), signal: AbortSignal.timeout(REQUEST_MS) })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`server ${response.status}`))))
      .then(({ text }) => typeof text === "string" && text.trim() ? { text, source: "ai" as const } : Promise.reject(new Error("fără text")))
      .catch(() => ({ text: reportText(report), source: "local" as const }))
      .then((next) => current && setStory(next));
    return () => { current = false; };
    // raportul e recalculat la fiecare randare; cererea pornește doar când se deschide fereastra sau se schimbă ziua
  }, [open, day]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg">{report.zi} în 30 de secunde</DialogTitle>
          <DialogDescription>Cifrele sunt calculate în dashboard din datele simulate; textul doar le povestește.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup type="single" variant="outline" value={String(day)} onValueChange={(value) => value && onDay(Number(value))} aria-label="Ziua raportului">
            {Array.from({ length: DAYS }, (_, d) => (
              <ToggleGroupItem key={d} value={String(d)} className="px-3 text-xs data-[state=on]:bg-raised data-[state=on]:text-ink">Ziua {d + 1}</ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Button className="ml-auto" onClick={() => setPrinting(true)} disabled={!story}><FileDown /> Exportă PDF</Button>
        </div>
        <ReportBody report={report} story={story} />
      </DialogContent>
      {printing && story && <ReportPrint report={report} story={story} onDone={() => setPrinting(false)} />}
    </Dialog>
  );
}

/** Conținutul raportului; aceleași clase merg și pe ecranul întunecat, și pe pagina albă tipărită. */
function ReportBody({ report: r, story }: { report: Report; story: Story }) {
  const facts: [string, string][] = [
    ["Vârful zilei", `${r.varf.ora} · ${number(r.varf.oameni)} oameni`],
    ["Incidente (SOS)", r.incidente.sos === null ? "nicio înregistrare pentru o zi simulată" : `${r.incidente.sos} în sesiunea live`],
    ["Decizii agenți", r.agenti ? `${r.agenti.propuse} propuse · ${r.agenti.aprobateCritic} aprobate de Critic · ${r.agenti.aprobateOm} de om` : "agenții rulează doar în sesiunea live"],
    [`${r.maine.zi} (${r.maine.sursa})`, `vârf la ${r.maine.ora} · ~${number(r.maine.oameni)} oameni`],
  ];
  return (
    <div className="flex flex-col gap-5 text-sm">
      <dl className="grid gap-3 sm:grid-cols-2">
        {facts.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-current/15 px-3 py-2.5">
            <dt className="text-xs opacity-70">{label}</dt>
            <dd className="mt-0.5 font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      <section aria-live="polite" aria-busy={!story}>
        <h3 className="text-xs font-medium opacity-70">{story ? (story.source === "ai" ? "Rezumat scris de AI din cifrele de mai sus" : "Rezumat generat local (serverul AI nu răspunde)") : "Se scrie rezumatul…"}</h3>
        {story && <div className="mt-2 flex flex-col gap-2.5 leading-relaxed">{story.text.split(/\n{2,}/).map((p, n) => <p key={n}>{p}</p>)}</div>}
      </section>

      <section>
        <h3 className="font-semibold">Cele mai vizitate locuri</h3>
        <ol className="mt-1.5 flex flex-col gap-1">
          {r.topLocuri.map((p) => <li key={p.nume} className="flex justify-between gap-3"><span>{p.nume}</span><span className="opacity-70">{number(p.vizite)} vizite · vârf {p.varf.ora}</span></li>)}
        </ol>
      </section>

      <section>
        <h3 className="font-semibold">Alerte care se repetă</h3>
        {r.alerteRecurente.length
          ? <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-5">{r.alerteRecurente.map((a) => <li key={a.text}>{a.text}</li>)}</ul>
          : <p className="mt-1.5 opacity-70">Niciun loc n-a trecut de prag la aceeași oră în mai multe zile.</p>}
      </section>

      <section>
        <h3 className="font-semibold">Recomandări</h3>
        <ol className="mt-1.5 flex list-decimal flex-col gap-1 pl-5">{r.recomandari.map((text, n) => <li key={n}>{text}</li>)}</ol>
      </section>
    </div>
  );
}

function ReportPrint({ report, story, onDone }: { report: Report; story: NonNullable<Story>; onDone: () => void }) {
  useEffect(() => {
    const title = document.title;
    document.title = `${report.zi} în 30 de secunde · Nibiru 2026`;
    const done = () => { document.title = title; onDone(); };
    window.addEventListener("afterprint", done, { once: true });
    const timer = setTimeout(() => window.print(), 50);
    return () => { clearTimeout(timer); window.removeEventListener("afterprint", done); document.title = title; };
  }, [report, onDone]);

  return createPortal(
    <article className="print-only bg-white font-sans text-[12px] text-neutral-900">
      <header className="mb-5 border-b-2 border-neutral-900 pb-3">
        <p className="text-[11px] uppercase tracking-wide text-neutral-500">Raport de final de zi · Nibiru 2026 · Costinești</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">{report.zi} în 30 de secunde</h1>
      </header>
      <ReportBody report={report} story={story} />
      <footer className="mt-6 border-t border-neutral-300 pt-2 text-[10px] text-neutral-500">{report.note}</footer>
    </article>,
    document.body,
  );
}
