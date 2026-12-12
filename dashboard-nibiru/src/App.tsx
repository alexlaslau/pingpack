import { useEffect, useMemo, useRef, useState } from "react";
import { Radio, Settings2, Siren, TriangleExclamationPoint, TrendingUp, Users, X } from "lucide-react";
import { People, buildCells, cellCorners, distanceMeters, toMeters, LEVELS, K_ANONYMITY } from "./lib/heat.js";
import { KINDS, loadPoints, savePoints, resetPoints } from "./lib/points.js";
import { startSimulation } from "./lib/sim.js";
import { connectLive } from "./lib/live.js";
import { crowdAt, daySeries, dayPeak, phonesAt, program, timeLabel } from "./lib/history.js";
import { FestivalMap, type Cell } from "./FestivalMap";
import { AreaChart, TrafficPanel } from "./Traffic";
import { FitDialog, Settings, fitTargets } from "./Settings";
import { OFFICIAL_MAP, loadOverlay, projection, saveOverlay, type Geo, type Overlay } from "./geo";
import { KIND_ICONS, KIND_ORDER, KIND_PLURAL, decimal, levelColor, number, type Kind, type Message, type Point } from "./kinds";
import { AnimatePresence, motion } from "motion/react";
import CountUp from "@/components/CountUp";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Analysis } from "./Analysis";
import { HrPanel } from "./HrPanel";
import { Agents } from "./Agents";
import { usePipeline } from "./usePipeline";
import { applyAction, makeStaff, staffingSnapshot } from "./lib/staff.js";

const STALE_SECONDS = 120;
const REDRAW_MS = 500;
const AREA_MARGIN_METERS = 80;
const RISK_DENSITY = 3.5;
const SHOWN_SOS = 6;

type Source = "sim" | "live";

function nearest(points: Point[], position: Geo) {
  let best: (Point & { distance: number }) | null = null;
  for (const point of points) {
    const distance = distanceMeters(position, point);
    if (!best || distance < best.distance) best = { ...point, distance };
  }
  return best;
}

const placeLabel = (place: ReturnType<typeof nearest>) =>
  !place ? "zonă fără nume" : place.distance < 40 ? `lângă ${place.name}` : `la ~${Math.round(place.distance)} m de ${place.name}`;

export function App() {
  const [points, setPointsState] = useState<Point[]>(loadPoints);
  const setPoints = (next: Point[]) => { savePoints(next); setPointsState(next); };
  const [origin, area] = useMemo(() => {
    const lats = points.map((p) => p.lat);
    const lons = points.map((p) => p.lon);
    const o = { lat: Math.max(...lats) + 0.002, lon: Math.min(...lons) - 0.002 };
    const m = points.map((p) => toMeters(p, o));
    const xs = m.map((p) => p.x);
    const ys = m.map((p) => p.y);
    return [o, { minX: Math.min(...xs) - AREA_MARGIN_METERS, maxX: Math.max(...xs) + AREA_MARGIN_METERS, minY: Math.min(...ys) - AREA_MARGIN_METERS, maxY: Math.max(...ys) + AREA_MARGIN_METERS }];
  }, []);

  const [source, setSource] = useState<Source>("sim");
  const [status, setStatus] = useState("simulare");
  const [phones, setPhones] = useState(5000);
  const [speed, setSpeed] = useState(5);
  const [sampling, setSampling] = useState(10);
  const people = useRef(new People());
  const simulation = useRef<ReturnType<typeof startSimulation> | null>(null);
  const [sos, setSos] = useState<Message[]>([]);
  const [tick, setTick] = useState(0);
  const [staff, setStaff] = useState(() => makeStaff(points));

  const [day, setDay] = useState(2);
  const [replay, setReplay] = useState<number | null>(null);
  const [kinds, setKinds] = useState<Set<Kind>>(() => new Set(KIND_ORDER));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ geo: Geo; at: number } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [view, setView] = useState("map");
  const [placing, setPlacing] = useState<{ name: string; kind: Kind } | null>(null);

  const [overlay, setOverlay] = useState<Overlay>(loadOverlay);
  const [fitting, setFitting] = useState<string | null>(null);
  const [imageNote, setImageNote] = useState("");
  const proj = useMemo(() => projection(overlay.pairs) ?? projection(OFFICIAL_MAP.pairs)!, [overlay]);

  // ---- sursa datelor ----
  useEffect(() => {
    people.current.clear();
    setSos([]);
    setReplay(null);
    const raiseSos = (message: Message) =>
      setSos((current) => (current.some((alert) => alert.msgId === message.msgId) ? current : [message, ...current].slice(0, 20)));
    const receive = (message: Message) => {
      if (message.type === "pos") people.current.update(message);
      if (message.type === "sos") raiseSos(message);
    };
    if (source === "live") {
      setStatus("deconectat");
      return connectLive(receive, setStatus);
    }
    setStatus("simulare");
    const sim = startSimulation({ points, origin, area, phones, receive, onSos: raiseSos });
    sim.setSpeed(speed);
    simulation.current = sim;
    return () => { sim.stop(); simulation.current = null; };
  }, [source, phones]);

  useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), REDRAW_MS);
    return () => clearInterval(timer);
  }, []);

  // ---- ce se vede: acum sau reluarea unei ore ----
  const snapshot = useMemo(() => (replay === null ? null : phonesAt(points, day, replay, area, origin)), [replay, day, points]);
  const positions = useMemo(() => {
    if (snapshot) return snapshot;
    people.current.forgetOlderThan(Math.floor(Date.now() / 1000) - STALE_SECONDS);
    return [...people.current.byId.entries()].map(([id, p]) => ({ id, ...p }));
  }, [tick, snapshot]);
  const cells: Cell[] = useMemo(() => buildCells(positions, origin, sampling) as Cell[], [positions, sampling]);

  const hotspots = useMemo(() => {
    const seen = new Set<string>();
    const items: { label: string; cell: Cell; center: Geo }[] = [];
    for (const cell of cells) {
      const center = cellCorners(cell, origin).center;
      const label = placeLabel(nearest(points, center));
      if (seen.has(label)) continue;
      seen.add(label);
      items.push({ label, cell, center });
      if (items.length === 6) break;
    }
    return items;
  }, [cells, points]);

  const risky = useMemo(() => [...new Set(cells.filter((c) => c.density >= RISK_DENSITY).map((c) => nearest(points, cellCorners(c, origin).center)?.name))].filter(Boolean) as string[], [cells, points]);
  const peak = useMemo(() => dayPeak(points, day), [points, day]);
  const allKinds = kinds.size === KIND_ORDER.length;
  const series = useMemo(
    () => daySeries(points, day, allKinds ? undefined : (point: Point) => kinds.has(point.kind)).map((s: { minute: number; phones: number }) => ({ minute: s.minute, value: s.phones * sampling })),
    [points, day, kinds, sampling],
  );
  const sets = useMemo(() => program(points, day).map((set: { pointId: string; start: number; end: number }) => ({ ...set, name: points.find((p) => p.id === set.pointId)?.name ?? "" })), [points, day]);

  const visiblePoints = points.filter((point) => kinds.has(point.kind));
  const selected = points.find((point) => point.id === selectedId) ?? null;
  const shownSos = replay === null ? sos.slice(0, SHOWN_SOS) : [];
  const lastSeen = (id: string) => people.current.byId.get(id);
  const sosPaths = shownSos.map((alert) => alert.path.map(lastSeen).filter(Boolean) as Geo[]).filter((path) => path.length > 1);

  const peopleNear = (point: Point) => positions.filter((p) => distanceMeters(point, p) <= KINDS[point.kind].radius).length * sampling;
  const hrSnapshot = useMemo(
    () => staffingSnapshot({ points, crowd: Object.fromEntries(points.map((p) => [p.id, peopleNear(p)])), staff, sos: replay === null ? sos : [] }),
    [positions, points, staff, sos, sampling],
  );
  const pipeline = usePipeline({ snapshot: hrSnapshot, points, day, paused: replay !== null });
  const [focusCycle, setFocusCycle] = useState<number | null>(null);
  const countByKind = (kind: Kind) => points.filter((p) => p.kind === kind).length;
  const toggleKind = (kind: Kind) => setKinds((current) => {
    if (current.size === KIND_ORDER.length) return new Set([kind]);
    const next = new Set(current);
    if (next.has(kind)) next.delete(kind);
    else next.add(kind);
    return next.size ? next : new Set(KIND_ORDER);
  });

  const live = source === "live";
  const connected = status === "conectat";

  return (
    <Tabs value={view} onValueChange={setView} className="flex min-h-full flex-col gap-0 lg:h-full">
      {/* ---- bara de sus ---- */}
      <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-6 gap-y-2 border-b border-line px-5 py-2">
        <div className="flex items-baseline gap-2.5">
          <span className="text-[17px] font-semibold tracking-tight">PingPack</span>
          <span className="text-sm text-muted-foreground">Nibiru 2026 · Costinești</span>
        </div>
        <TabsList aria-label="Ecran">
          <TabsTrigger value="map" className="px-3">Hartă</TabsTrigger>
          <TabsTrigger value="analysis" className="px-3">Analiză</TabsTrigger>
          <TabsTrigger value="agents" className="px-3">Agenți</TabsTrigger>
        </TabsList>
        <ToggleGroup type="single" variant="outline" value={source} onValueChange={(value) => value && setSource(value as Source)} aria-label="Sursa datelor">
          <ToggleGroupItem value="sim" className="px-3.5 data-[state=on]:bg-raised data-[state=on]:text-ink">Simulare</ToggleGroupItem>
          <ToggleGroupItem value="live" className="px-3.5 data-[state=on]:bg-raised data-[state=on]:text-ink">Live</ToggleGroupItem>
        </ToggleGroup>
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <span className={`size-2 rounded-full ${replay !== null ? "bg-faint" : live && !connected ? "bg-sos" : "bg-lime"}`} />
          {replay !== null ? `Reluare · Ziua ${day + 1}, ${timeLabel(replay)}` : live ? (connected ? "Live · gateway conectat" : "Live · gateway deconectat, reîncerc") : "Simulare în timp real"}
        </p>
        <Button variant="outline" size="lg" onClick={() => setSettingsOpen(true)} className="ml-auto">
          <Settings2 /> Setări
        </Button>
      </header>

      <TabsContent value="analysis" className="min-h-0 overflow-y-auto text-base">
        <Analysis points={points} sampling={sampling} onOpenSettings={() => setSettingsOpen(true)} sos={sos} liveDay={day} cycles={pipeline.cycles} />
      </TabsContent>

      <TabsContent value="agents" className="min-h-0 overflow-y-auto text-base">
        <Agents pipeline={pipeline} paused={replay !== null} focusCycle={focusCycle} />
      </TabsContent>

      <TabsContent value="map" forceMount className="flex min-h-0 flex-col text-base data-[state=inactive]:hidden">
      {/* ---- statistici ---- */}
      <section aria-label="Pe scurt" className="grid shrink-0 gap-3 px-5 pt-4 sm:grid-cols-3">
        <Stat icon={Users} label={replay === null ? "Oameni acum" : `Oameni la ${timeLabel(replay)}`} value={positions.length * sampling} detail={`${number(positions.length)} ${positions.length === 1 ? "telefon" : "telefoane"} · 1 din ${sampling} are app-ul`} />
        <Stat
          icon={TriangleExclamationPoint}
          label="Zone în risc"
          value={risky.length}
          detail={risky.length ? risky.slice(0, 3).join(", ") : `Nicio zonă peste ${decimal(RISK_DENSITY)} pers/m²`}
          alert={risky.length > 0}
        />
        <Stat icon={TrendingUp} label={`Vârful zilei · Ziua ${day + 1}`} value={peak.phones * sampling} detail={`la ${timeLabel(peak.minute)} · simulare`} />
      </section>

      {/* ---- lucru ---- */}
      <main className="grid min-h-0 flex-1 gap-3 p-5 pt-3 lg:grid-cols-[minmax(0,1fr)_440px]">
        <div className="relative aspect-[1180/1020] min-h-0 overflow-hidden rounded-xl border border-line lg:aspect-auto">
            <FestivalMap
              src={overlay.src}
              projection={proj}
              origin={origin}
              positions={positions}
              sampling={sampling}
              points={visiblePoints}
              selectedId={selectedId}
              onSelect={setSelectedId}
              sos={shownSos}
              sosPaths={sosPaths}
              placing={placing !== null}
              onPlace={(geo) => {
                if (!placing) return;
                setPoints([...points, { id: crypto.randomUUID(), ...placing, ...geo }]);
                setPlacing(null);
              }}
              focus={focus}
            >
              <div data-ui role="group" aria-label="Filtre puncte" className="absolute left-4 top-4 flex max-w-[calc(100%-2rem)] gap-1.5 overflow-x-auto max-lg:pb-1 lg:max-w-[calc(100%-22rem)] lg:flex-wrap">
                {KIND_ORDER.filter(countByKind).map((kind) => {
                  const Icon = KIND_ICONS[kind];
                  const on = kinds.has(kind) && !allKinds;
                  return (
                    <Toggle key={kind} size="sm" pressed={kinds.has(kind)} onPressedChange={() => toggleKind(kind)} className={`h-8 shrink-0 border px-2.5 text-xs shadow-[0_2px_10px_rgb(0_0_0/0.35)] ${on ? "border-lime bg-lime text-lime-ink hover:bg-lime/90 hover:text-lime-ink data-[state=on]:bg-lime data-[state=on]:text-lime-ink" : kinds.has(kind) ? "border-white/10 bg-panel/95 text-ink hover:bg-raised data-[state=on]:bg-panel/95" : "border-white/5 bg-panel/70 text-faint hover:text-ink"}`}>
                      <Icon /> {KIND_PLURAL[kind]} <span className={on ? "text-lime-ink/70" : "text-faint"}>{countByKind(kind)}</span>
                    </Toggle>
                  );
                })}
              </div>

              {placing && (
                <p data-ui className="absolute left-1/2 top-16 flex -translate-x-1/2 items-center gap-3 rounded-lg bg-ink px-3 py-2 text-sm text-ground shadow-lg">
                  Click pe hartă unde e „{placing.name}”.
                  <button type="button" onClick={() => setPlacing(null)} className="font-semibold underline underline-offset-2">Renunță</button>
                </p>
              )}

              {selected && (
                <PlaceCard
                  point={selected}
                  now={replay === null ? peopleNear(selected) : (crowdAt(points, day, replay).byPoint.get(selected.id) ?? 0) * sampling}
                  replay={replay}
                  day={day}
                  series={daySeries(points, day, (p: Point) => p.id === selected.id).map((s: { minute: number; phones: number }) => ({ minute: s.minute, value: s.phones * sampling }))}
                  sets={sets.filter((set: { pointId: string }) => set.pointId === selected.id)}
                  onClose={() => setSelectedId(null)}
                />
              )}

              <ul data-ui aria-label="Legendă densitate" className="absolute bottom-4 right-4 hidden gap-3 rounded-lg sm:flex border border-line bg-panel/95 px-3 py-2 text-[11px] text-muted-foreground shadow-[0_4px_16px_rgb(0_0_0/0.4)]">
                {LEVELS.map((level: (typeof LEVELS)[number], n: number) => (
                  <li key={level.label} className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-sm" style={{ background: levelColor(level) }} />
                    {level.label} <span className="text-faint">{n === 0 ? "<2" : n === LEVELS.length - 1 ? ">5" : `${decimal(LEVELS[n - 1].max)}–${level.max}`}</span>
                  </li>
                ))}
              </ul>
            </FestivalMap>
        </div>

        <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto pb-1">
          <section aria-labelledby="sos-title" className={`flex h-40 min-h-24 shrink-0 resize-y flex-col overflow-hidden rounded-xl border ${shownSos.length ? "border-sos/60 bg-[oklch(0.2_0.04_27)]" : "border-line bg-panel"}`}>
            <h2 id="sos-title" className="flex items-center gap-2 px-4 pb-2 pt-3.5 text-sm font-semibold">
              <Siren size={16} className={shownSos.length ? "text-sos" : "text-muted-foreground"} /> SOS
              {shownSos.length > 0 && <span className="rounded-full bg-sos px-2 text-xs font-bold text-white">{shownSos.length}</span>}
            </h2>
            <ol aria-live="polite" className="min-h-0 overflow-y-auto px-2 pb-2">
              <AnimatePresence initial={false}>
              {shownSos.length ? shownSos.map((alert) => (
                <motion.li key={alert.msgId} layout initial={{ opacity: 0, y: -8, backgroundColor: "rgb(255 80 60 / 0.25)" }} animate={{ opacity: 1, y: 0, backgroundColor: "rgb(255 80 60 / 0)" }} transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1], backgroundColor: { duration: 1.6 } }} className="rounded-lg">
                  <button type="button" onClick={() => setFocus({ geo: alert, at: Date.now() })} className="flex w-full flex-col gap-0.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-white/5">
                    <span className="flex items-baseline gap-2 text-sm">
                      <strong className="font-semibold text-sos">{alert.id}</strong>
                      <span className="truncate">{placeLabel(nearest(points, alert))}</span>
                      <time className="ml-auto text-xs text-muted-foreground">{new Date(alert.ts * 1000).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" })}</time>
                    </span>
                    <span className="text-xs text-muted-foreground">Traseu: {alert.path.join(" → ")}</span>
                  </button>
                </motion.li>
              )) : (
                <li className="px-2 py-2 text-sm text-muted-foreground">{replay === null ? "Niciun SOS. Când cineva apasă SOS în app, apare aici și pe hartă, cu traseul prin telefoane." : "SOS-urile se văd doar în timp real."}</li>
              )}
              </AnimatePresence>
            </ol>
          </section>
          <section aria-labelledby="hot-title" className="flex h-64 min-h-24 shrink-0 resize-y flex-col overflow-hidden rounded-xl border border-line bg-panel">
            <h2 id="hot-title" className="px-4 pb-2 pt-3.5 text-sm font-semibold">Cele mai aglomerate locuri</h2>
            <ol className="min-h-0 overflow-y-auto px-2 pb-2">
              {hotspots.length ? hotspots.map(({ label, cell, center }) => (
                <li key={label}>
                  <button type="button" onClick={() => setFocus({ geo: center, at: Date.now() })} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-raised">
                    <span className="w-[4.75rem] shrink-0 rounded-md px-1.5 py-0.5 text-center text-[11px] font-semibold text-white" style={{ background: levelColor(cell.level) }}>{cell.level.label}</span>
                    <span className="min-w-0 flex-1 truncate text-sm">{label}</span>
                    <span className="text-sm font-semibold">{decimal(cell.density)}</span>
                    <span className="w-9 text-[11px] leading-tight text-faint">pers/m²</span>
                  </button>
                </li>
              )) : (
                <li className="px-2 py-2 text-sm text-muted-foreground">Încă nu sunt destule date. Zonele cu sub {K_ANONYMITY} telefoane nu apar, ca nimeni să nu poată fi recunoscut.</li>
              )}
            </ol>
          </section>
          <HrPanel snapshot={hrSnapshot} paused={replay !== null} pipeline={pipeline} onApprove={(action) => setStaff((current) => applyAction(current, action, points))} onReasoning={(id) => { setFocusCycle(id); setView("agents"); }} />
          <div className="h-[300px] min-h-[230px] shrink-0 resize-y overflow-hidden rounded-xl">
            <TrafficPanel
              series={series}
              sets={allKinds || kinds.has("stage") ? sets : []}
              day={day}
              onDay={setDay}
              replay={replay}
              onScrub={setReplay}
              onLive={() => setReplay(null)}
              scope={allKinds ? "Tot festivalul" : [...kinds].map((k) => KIND_PLURAL[k]).join(", ")}
            />
          </div>
        </aside>
      </main>
      </TabsContent>

      <Settings
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        simulating={source === "sim"}
        phones={phones}
        onPhones={setPhones}
        speed={speed}
        onSpeed={(value) => { setSpeed(value); simulation.current?.setSpeed(value); }}
        onConcert={(id) => { const stage = points.find((p) => p.id === id); if (stage) simulation.current?.concert(stage); setSettingsOpen(false); }}
        sampling={sampling}
        onSampling={setSampling}
        points={points}
        onPlacePoint={(draft) => { setPlacing(draft); setSettingsOpen(false); }}
        onRemovePoint={(id) => { setPoints(points.filter((p) => p.id !== id)); if (id === selectedId) setSelectedId(null); }}
        onResetPoints={() => setPointsState(resetPoints())}
        onSponsor={(id, sponsor) => setPoints(points.map((p) => (p.id === id ? { ...p, sponsor } : p)))}
        official={overlay.src === OFFICIAL_MAP.src}
        onImage={(file) => {
          const reader = new FileReader();
          reader.onload = () => { setFitting(String(reader.result)); setSettingsOpen(false); };
          reader.readAsDataURL(file);
        }}
        onOfficial={() => { saveOverlay(null); setOverlay(OFFICIAL_MAP); setImageNote(""); }}
        imageNote={imageNote}
      />
      {fitting && (
        <FitDialog
          src={fitting}
          targets={fitTargets(points)}
          onCancel={() => setFitting(null)}
          onDone={(pairs) => {
            const next = { src: fitting, pairs };
            setImageNote(saveOverlay(next) ? "" : "Imaginea e prea mare ca s-o țin minte după reîncărcare.");
            setOverlay(next);
            setFitting(null);
          }}
        />
      )}
    </Tabs>
  );
}

function Stat({ icon: Icon, label, value, detail, alert = false }: { icon: typeof Users; label: string; value: number; detail: string; alert?: boolean }) {
  return (
    <div className={`flex items-center gap-4 rounded-xl border px-4 py-3 ${alert ? "border-sos/60 bg-[oklch(0.2_0.04_27)]" : "border-line bg-panel"}`}>
      <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${alert ? "bg-sos/20 text-sos" : "bg-raised text-muted-foreground"}`}><Icon size={18} /></span>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`text-2xl font-semibold leading-tight tracking-tight ${alert ? "text-sos" : ""}`}>
          <CountUp to={value} separator="." duration={0.7} trigger="load" mode="roll" />
        </p>
        <p className="truncate text-xs text-faint">{detail}</p>
      </div>
    </div>
  );
}

type PlaceCardProps = { point: Point; now: number; replay: number | null; day: number; series: { minute: number; value: number }[]; sets: { start: number; end: number }[]; onClose: () => void };

function PlaceCard({ point, now, replay, day, series, sets, onClose }: PlaceCardProps) {
  const Icon = KIND_ICONS[point.kind];
  const peak = series.reduce((best, slot) => (slot.value > best.value ? slot : best), series[0]);
  return (
    <article data-ui aria-labelledby="place-title" className="absolute right-4 top-4 flex w-[19rem] flex-col gap-3 rounded-xl border border-line bg-panel/97 p-4 shadow-[0_8px_32px_rgb(0_0_0/0.5)]">
      <header className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-lime text-lime-ink"><Icon size={17} /></span>
        <div className="min-w-0 flex-1">
          <h3 id="place-title" className="truncate font-semibold">{point.name}</h3>
          <p className="text-xs text-muted-foreground">{KINDS[point.kind].label}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Închide" className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-raised hover:text-ink"><X size={16} /></button>
      </header>
      <div className="flex gap-6">
        <div>
          <p className="text-xs text-muted-foreground">{replay === null ? "Acum, în jur" : `La ${timeLabel(replay)}`}</p>
          <p className="text-xl font-semibold">{number(now)} <span className="text-xs font-normal text-faint">oameni</span></p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Vârf · Ziua {day + 1}</p>
          <p className="text-xl font-semibold">{number(peak?.value ?? 0)} <span className="text-xs font-normal text-faint">la {timeLabel(peak?.minute ?? 0)}</span></p>
        </div>
      </div>
      <AreaChart series={series} cursor={replay} className="h-16 w-full" />
      {sets.length > 0 && (
        <p className="text-xs text-muted-foreground"><Radio size={12} className="mr-1 inline" />Concerte: {sets.map((set) => `${timeLabel(set.start)}–${timeLabel(set.end)}`).join(", ")}</p>
      )}
    </article>
  );
}
