import { useEffect, useRef, useState } from "react";
import { SendHorizontal, Trash2 } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { askContext } from "./lib/askContext.js";
import type { Point } from "./kinds";
import { Button } from "@/components/ui/button";

const ENDPOINT = "http://localhost:8788/analytics/chat";
const REQUEST_MS = 25_000;
const MAX_MESSAGES = 20;
const MAX_CHARS = 2000;
const NO_SERVER = "Chatul are nevoie de serverul AI: rulează `npm run ai` în dashboard-nibiru.";
const RETRY = "Nu am primit răspuns. Încearcă din nou.";
const SUGGESTIONS = ["Care a fost cel mai aglomerat bar în Ziua 2?", "La ce oră vine vârful în fiecare zi?", "Ce locuri intră în Risc în fiecare seară?", "Câți oameni vin mâine și la ce oră?", "Cum au mers sponsorii?"];

type Message = { role: "user" | "assistant"; content: string };

export function AnalyticsChat({ points, grid, sampling, settings }: { points: Point[]; grid: Map<string, number>[][]; sampling: number; settings: { level: number; minDays: number; growth: number } }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: reduce ? "auto" : "smooth" });
  }, [messages, busy, error, reduce]);

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    const history: Message[] = [...messages, { role: "user", content: question }];
    setMessages(history);
    setDraft("");
    setError(null);
    setBusy(true);
    try {
      // serverul primește cel mult 20 de mesaje a câte 2000 de caractere
      const recent = history.slice(-MAX_MESSAGES).map((m) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }));
      const response = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ context: askContext({ points, grid, sampling, settings }), messages: recent }),
        signal: AbortSignal.timeout(REQUEST_MS),
      });
      if (!response.ok) throw new Error(response.status === 503 ? NO_SERVER : RETRY);
      const { answer } = await response.json();
      setMessages([...history, { role: "assistant", content: answer }]);
    } catch (failure) {
      // întrebarea se întoarce în câmp, ca istoricul să rămână user/asistent pe rând
      setMessages(messages);
      setDraft(question);
      setError(failure instanceof Error && failure.message === RETRY ? RETRY : NO_SERVER);
    } finally {
      setBusy(false);
      input.current?.focus();
    }
  };

  const clear = () => {
    setMessages([]);
    setError(null);
    input.current?.focus();
  };

  return (
    <section aria-label="Întreabă despre analiză" className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-panel">
      <div ref={list} role="log" aria-live="polite" aria-busy={busy} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-5">
        {messages.length === 0 && (
          <div className="m-auto flex max-w-lg flex-col items-center gap-4 text-center">
            <div>
              <h2 className="text-sm font-semibold">Întreabă despre festival</h2>
              <p className="mt-1 text-sm text-muted-foreground">Răspunsurile vin doar din cifrele din Rapoarte: oameni pe ore, locuri, vizite, sponsori, alerte istorice și prognoza de mâine. Datele sunt simulate.</p>
            </div>
            <ul className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((suggestion) => (
                <li key={suggestion}>
                  <Button variant="outline" size="sm" className="h-auto whitespace-normal py-1.5 text-left" onClick={() => send(suggestion)} disabled={busy}>{suggestion}</Button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {messages.map((message, n) => (
          <p
            key={n}
            className={`max-w-[75ch] whitespace-pre-wrap rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${message.role === "user" ? "ml-auto bg-raised text-ink" : "mr-auto border border-line bg-ground/50"}`}
          >
            <span className="sr-only">{message.role === "user" ? "Tu: " : "Asistent: "}</span>
            {message.content}
          </p>
        ))}
        {busy && (
          <p className="mr-auto flex items-center gap-1 rounded-xl border border-line bg-ground/50 px-3.5 py-3.5">
            <span className="sr-only">Asistentul scrie…</span>
            {[0, 150, 300].map((delay) => (
              <span key={delay} aria-hidden className="size-1.5 rounded-full bg-muted-foreground motion-safe:animate-pulse" style={{ animationDelay: `${delay}ms` }} />
            ))}
          </p>
        )}
        {error && <p role="alert" className="mr-auto rounded-lg border border-sos/60 px-3.5 py-2.5 text-sm text-sos">{error}</p>}
      </div>

      <form
        className="flex shrink-0 items-end gap-2 border-t border-line p-3"
        onSubmit={(event) => { event.preventDefault(); send(draft); }}
      >
        <label htmlFor="analytics-question" className="sr-only">Întrebarea ta despre analiză</label>
        <textarea
          id="analytics-question"
          ref={input}
          rows={2}
          maxLength={MAX_CHARS}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(draft); }
          }}
          placeholder="Ex.: Care a fost cel mai aglomerat bar în Ziua 2?"
          className="min-h-10 flex-1 resize-none rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
        />
        <Button type="submit" disabled={busy || !draft.trim()}><SendHorizontal /> Trimite</Button>
        <Button type="button" variant="outline" onClick={clear} disabled={busy || (!messages.length && !error)}><Trash2 /> Șterge conversația</Button>
      </form>
    </section>
  );
}
