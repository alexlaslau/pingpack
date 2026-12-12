import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, LabelList, Line, LineChart, XAxis, YAxis } from "recharts";
import { Check, FileDown, FileSpreadsheet, LayoutGrid, Move, NotebookText, RotateCcw, Settings2 } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { DAYS, daySeries, program, timeLabel } from "./lib/history.js";
import { crowdGrid, reportCsv, sponsorReport, sponsorsOf, standDay } from "./lib/analytics.js";
import { alertAction, alertText, recurringAlerts } from "./lib/alerts.js";
import { dayTrend, forecastDay } from "./lib/forecast.js";
import { dayReport } from "./lib/dayReport.js";
import { LEVELS } from "./lib/heat.js";
import { KIND_ICONS, KIND_PLURAL, decimal, levelColor, number, type Kind, type Message, type Point } from "./kinds";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Toggle } from "@/components/ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { AnalyticsChat } from "./AnalyticsChat";
import { Card, WidgetGrid, defaultLayouts, useSaved, type Widget } from "./WidgetGrid";
import { DayReportDialog } from "./DayReport";
import type { Cycle } from "./usePipeline";

type Report = ReturnType<typeof sponsorReport>;
type Slot = { minute: number; phones: number };

const STAND_KINDS: Kind[] = ["bar", "food", "activity"];
const PLACE_KINDS: Kind[] = ["stage", "bar", "food", "activity", "wc"];
const DAY_COLORS = ["var(--chart-4)", "var(--chart-2)", "var(--chart-1)"];
const minutes = (value: number) => `${Math.round(value)} min`;
const when = (day: number, minute: number) => `Ziua ${day + 1}, ${timeLabel(minute)}`;

const WIDGETS: Widget[] = [
  { id: "kpis", title: "Pe scurt", lg: { x: 0, y: 0, w: 12, h: 4 }, small: 7 },
  { id: "hours", title: "Oameni în festival, pe ore", lg: { x: 0, y: 4, w: 7, h: 10 }, small: 10 },
  { id: "kinds", title: "Vizite pe tip de loc", lg: { x: 7, y: 4, w: 5, h: 10 }, small: 9 },
  { id: "forecast", title: "Prognoză pentru mâine", lg: { x: 0, y: 14, w: 7, h: 11 }, small: 12 },
  { id: "alerts", title: "Alerte istorice", lg: { x: 7, y: 14, w: 5, h: 11 }, small: 11 },
  { id: "top", title: "Cele mai vizitate locuri", lg: { x: 0, y: 25, w: 7, h: 10 }, small: 10 },
  { id: "sponsors", title: "Sponsori", lg: { x: 7, y: 25, w: 5, h: 10 }, small: 12 },
];
const LEVEL_CHOICES = [1, 2, 3]; // Aglomerat, Risc, Pericol
const SAVED = { layouts: defaultLayouts(WIDGETS), hidden: [] as string[], level: 2, minDays: 2, growth: null as number | null };

function Figure({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="rounded-lg border border-line bg-ground/50 px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
      <p className="mt-0.5 text-xs text-faint">{detail}</p>
    </div>
  );
}

function Setting({ label, value, children }: { label: string; value: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2">
      <Label className="flex justify-between font-normal text-muted-foreground">{label} <output className="font-semibold text-ink">{value}</output></Label>
      {children}
    </div>
  );
}

export function Analysis({ points, sampling, onOpenSettings, sos, liveDay, cycles }: {
  points: Point[]; sampling: number; onOpenSettings: () => void; sos: Message[]; liveDay: number; cycles: Cycle[];
}) {
  const [range, setRange] = useState("all");
  const [tab, setTab] = useState("reports");
  const [saved, setSaved] = useSaved(SAVED);
  const save = (patch: Partial<typeof SAVED>) => setSaved((current) => ({ ...current, ...patch }));
  const [editing, setEditing] = useState(false);
  const [reportDay, setReportDay] = useState<number | null>(null);
  const days = range === "all" ? Array.from({ length: DAYS }, (_, d) => d) : [Number(range)];
  const grid = useMemo(() => crowdGrid(points), [points]);
  const totals = useMemo(() => Array.from({ length: DAYS }, (_, d) => daySeries(points, d) as Slot[]), [points]);
  const places = useMemo(
    () => points.filter((p) => PLACE_KINDS.includes(p.kind)).map((point) => ({ point, days: Array.from({ length: DAYS }, (_, d) => standDay(grid, point, d)) })),
    [grid, points],
  );
  const sponsors = useMemo(() => sponsorsOf(points).map((name) => sponsorReport(grid, points, name)), [grid, points]);
  const [printing, setPrinting] = useState<Report | null>(null);

  const alerts = useMemo(() => recurringAlerts(grid, points, { level: saved.level, minDays: saved.minDays, sampling }), [grid, points, saved.level, saved.minDays, sampling]);
  const trend = useMemo(() => dayTrend(totals), [totals]);
  const growth = saved.growth ?? trend;
  // programul de mâine nu există încă în date: refolosim programul ultimei zile
  const tomorrowSets = useMemo(() => program(points, DAYS - 1), [points]);
  const forecast = useMemo(() => forecastDay(totals, tomorrowSets, growth), [totals, tomorrowSets, growth]);

  // vârful festivalului în zilele alese
  const peak = days.map((d) => ({ day: d, ...totals[d].reduce((a, b) => (b.phones > a.phones ? b : a)) })).reduce((a, b) => (b.phones > a.phones ? b : a));
  const inRange = places.map(({ point, days: all }) => {
    const chosen = days.map((d) => all[d]);
    const visitors = chosen.reduce((sum, d) => sum + d.visitors, 0);
    const dwell = visitors ? chosen.reduce((sum, d) => sum + d.dwell * d.visitors, 0) / visitors : 0;
    const best = chosen.reduce((a, b) => (b.peak.phones > a.peak.phones ? b : a));
    return { point, visitors, dwell, peak: { day: best.day, ...best.peak } };
  });
  const stands = inRange.filter((p) => STAND_KINDS.includes(p.point.kind));
  const standVisits = stands.reduce((sum, p) => sum + p.visitors, 0);
  const standDwell = standVisits ? stands.reduce((sum, p) => sum + p.dwell * p.visitors, 0) / standVisits : 0;
  const top = inRange.filter((p) => p.point.kind !== "wc").sort((a, b) => b.visitors - a.visitors).slice(0, 8);

  const byHour = totals[0].map((slot, n) => ({ label: timeLabel(slot.minute), ...Object.fromEntries(totals.map((series, d) => [`d${d}`, series[n].phones * sampling])) }));
  const hourTicks = byHour.filter((_, n) => n % 8 === 0).map((row) => row.label);
  const dayConfig = Object.fromEntries(DAY_COLORS.map((color, d) => [`d${d}`, { label: `Ziua ${d + 1}`, color }])) satisfies ChartConfig;
  const byKind = PLACE_KINDS.map((kind) => ({ kind: KIND_PLURAL[kind], visits: inRange.filter((p) => p.point.kind === kind).reduce((sum, p) => sum + p.visitors, 0) * sampling }));
  const forecastRows = forecast.rows.map((r) => ({ label: timeLabel(r.minute), band: r.band.map((v) => v * sampling), forecast: r.forecast * sampling, ...Object.fromEntries(r.days.map((v, d) => [`d${d}`, v * sampling])) }));
  const forecastConfig = { ...dayConfig, forecast: { label: `Ziua ${DAYS + 1} (prognoză)`, color: "var(--color-lime)" }, band: { label: "Interval zile", color: "var(--chart-3)" } } satisfies ChartConfig;
  const rangeNote = range === "all" ? "toate cele 3 zile" : `Ziua ${Number(range) + 1}`;
  const levelName = (level: number) => LEVELS[level].label;

  const render = (id: string) => {
    const title = WIDGETS.find((w) => w.id === id)!.title;
    switch (id) {
      case "kpis":
        return (
          <Card title={title} editing={editing}>
            <div className="grid gap-3 @md:grid-cols-2 @4xl:grid-cols-4">
              <Figure label="Oameni la vârf" value={number(peak.phones * sampling)} detail={when(peak.day, peak.minute)} />
              <Figure label="Vizite la standuri" value={number(standVisits * sampling)} detail="baruri, mâncare și activități" />
              <Figure label="Timp mediu la un stand" value={minutes(standDwell)} detail="ponderat cu numărul de vizite" />
              <Figure label="Sponsori" value={String(sponsors.length)} detail={`${sponsors.reduce((sum, s) => sum + s.stands.length, 0)} standuri cu sponsor`} />
            </div>
          </Card>
        );
      case "hours":
        return (
          <Card title={title} note="Fiecare zi, de la 16:00 la 04:00" editing={editing}>
            <div className="flex h-full flex-col gap-3">
              <ChartContainer config={dayConfig} className="aspect-auto min-h-32 w-full flex-1">
                <LineChart data={byHour} margin={{ left: 4, right: 12, top: 4 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 4" />
                  <XAxis dataKey="label" ticks={hourTicks} tickLine={false} axisLine={false} tickMargin={8} />
                  <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={(v) => number(v)} />
                  <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
                  {Array.from({ length: DAYS }, (_, d) => (
                    <Line key={d} dataKey={`d${d}`} type="monotone" stroke={`var(--color-d${d})`} strokeWidth={days.includes(d) ? 2.25 : 1.25} strokeOpacity={days.includes(d) ? 1 : 0.3} dot={false} isAnimationActive={false} />
                  ))}
                </LineChart>
              </ChartContainer>
              <DayLegend />
            </div>
          </Card>
        );
      case "kinds":
        return (
          <Card title={title} note={range === "all" ? "Toate cele 3 zile" : `Ziua ${Number(range) + 1}`} editing={editing}>
            <ChartContainer config={{ visits: { label: "Vizite", color: "var(--chart-1)" } }} className="aspect-auto h-full min-h-32 w-full">
              <BarChart data={byKind} layout="vertical" margin={{ left: 8, right: 64 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="kind" tickLine={false} axisLine={false} width={72} />
                <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
                <Bar dataKey="visits" fill="var(--color-visits)" radius={4} isAnimationActive={false}>
                  <LabelList dataKey="visits" position="right" offset={8} className="fill-foreground" formatter={(v) => number(Number(v))} />
                </Bar>
              </BarChart>
            </ChartContainer>
          </Card>
        );
      case "forecast":
        return (
          <Card
            title={title}
            note={`Ziua ${DAYS + 1}: media zilelor, adusă la nivelul Zilei ${DAYS} × creștere, plus 10% la seturile de headliner (22:00–01:00). Programul de mâine nu e introdus, așa că folosim programul din Ziua ${DAYS} (${forecast.headliners} seturi de headliner).`}
            editing={editing}
            settings={
              <Setting label="Creștere față de ieri (%)" value={`${growth >= 0 ? "+" : ""}${Math.round(growth * 100)}%`}>
                <Slider min={-30} max={50} step={1} value={[Math.round(growth * 100)]} onValueChange={([v]) => save({ growth: v / 100 })} aria-label="Creștere față de ieri (%)" aria-valuetext={`${Math.round(growth * 100)}%`} />
                <p className="text-xs text-muted-foreground">
                  Trendul din cele 3 zile: {trend >= 0 ? "+" : ""}{Math.round(trend * 100)}% pe zi.{" "}
                  {saved.growth !== null && <button type="button" className="underline underline-offset-2 hover:text-ink" onClick={() => save({ growth: null })}>Folosește trendul</button>}
                </p>
              </Setting>
            }
          >
            <div className="flex h-full flex-col gap-3">
              <p className="text-sm">
                Vârf estimat la <strong>{timeLabel(forecast.peak.minute)}</strong>, cu <strong>~{number(forecast.peak.phones * sampling)}</strong> oameni.
              </p>
              <ChartContainer config={forecastConfig} className="aspect-auto min-h-32 w-full flex-1">
                <ComposedChart data={forecastRows} margin={{ left: 4, right: 12, top: 4 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 4" />
                  <XAxis dataKey="label" ticks={hourTicks} tickLine={false} axisLine={false} tickMargin={8} />
                  <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={(v) => number(v)} />
                  <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
                  <Area dataKey="band" type="monotone" stroke="none" fill="var(--color-band)" fillOpacity={0.15} tooltipType="none" isAnimationActive={false} />
                  {Array.from({ length: DAYS }, (_, d) => (
                    <Line key={d} dataKey={`d${d}`} type="monotone" stroke={`var(--color-d${d})`} strokeWidth={1.25} strokeOpacity={0.35} dot={false} isAnimationActive={false} />
                  ))}
                  <Line dataKey="forecast" type="monotone" stroke="var(--color-forecast)" strokeWidth={2.25} strokeDasharray="6 4" dot={false} isAnimationActive={false} />
                </ComposedChart>
              </ChartContainer>
              <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5"><span className="h-0 w-4 border-t-2 border-dashed" style={{ borderColor: "var(--color-lime)" }} />Prognoză Ziua {DAYS + 1}</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm" style={{ background: "var(--chart-3)", opacity: 0.25 }} />Minim–maxim din zilele 1–3</span>
                <span>Zilele trecute: linii estompate</span>
              </div>
            </div>
          </Card>
        );
      case "alerts":
        return (
          <Card
            title={title}
            note={`Locuri care trec în ${levelName(saved.level)} sau mai rău cam la aceeași oră în cel puțin ${saved.minDays} ${saved.minDays === 1 ? "zi" : "zile"}. Densitate = oameni / aria locului, pragurile heatmap-ului.`}
            editing={editing}
            settings={
              <>
                <Setting label="Prag" value={levelName(saved.level)}>
                  <Slider min={1} max={3} step={1} value={[saved.level]} onValueChange={([v]) => save({ level: v })} aria-label="Prag de aglomerație" aria-valuetext={levelName(saved.level)} />
                  <p className="flex justify-between text-xs text-faint">{LEVEL_CHOICES.map((l) => <span key={l}>{levelName(l)}</span>)}</p>
                </Setting>
                <Setting label="Minim zile" value={`${saved.minDays} din ${DAYS}`}>
                  <Slider min={1} max={DAYS} step={1} value={[saved.minDays]} onValueChange={([v]) => save({ minDays: v })} aria-label="Minim zile" aria-valuetext={`${saved.minDays} din ${DAYS}`} />
                </Setting>
              </>
            }
          >
            {alerts.length ? (
              <ul className="flex flex-col gap-2">
                {alerts.map((a) => (
                  <li key={`${a.point.id}-${a.start}`} className="rounded-lg border border-line bg-ground/50 px-3 py-2.5 text-sm">
                    <p className="flex items-start gap-2 font-medium">
                      <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: levelColor(LEVELS[saved.level]) }} />
                      {alertText(a, DAYS)}
                    </p>
                    <p className="mt-1 pl-4 text-xs text-muted-foreground">
                      {a.days.map((d) => `Ziua ${d + 1}`).join(", ")} · vârf {decimal(a.peak.density)} oameni/m² ({when(a.peak.day, a.peak.minute)})
                    </p>
                    <p className="mt-1 pl-4 text-xs text-lime">{alertAction(a)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Niciun loc nu ajunge în {levelName(saved.level)} la aceeași oră în {saved.minDays} sau mai multe zile.</p>
            )}
          </Card>
        );
      case "top":
        return (
          <Card title={title} note={`Scene și standuri · ${rangeNote}`} editing={editing}>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b border-line">
                  <th className="py-2 pr-4 font-medium">Loc</th>
                  <th className="py-2 pr-4 text-right font-medium">Vizite</th>
                  <th className="py-2 pr-4 text-right font-medium">Timp mediu</th>
                  <th className="py-2 text-right font-medium">Cel mai aglomerat</th>
                </tr>
              </thead>
              <tbody>
                {top.map(({ point, visitors, dwell, peak: best }) => {
                  const Icon = KIND_ICONS[point.kind];
                  return (
                    <tr key={point.id} className="border-b border-line/60 last:border-0">
                      <td className="py-2.5 pr-4">
                        <span className="flex items-center gap-2.5">
                          <Icon size={15} className="text-muted-foreground" />
                          {point.name}
                          {point.sponsor?.trim() && <span className="rounded-md bg-lime/15 px-1.5 py-0.5 text-[11px] font-medium text-lime">{point.sponsor.trim()}</span>}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 text-right font-medium">{number(visitors * sampling)}</td>
                      <td className="py-2.5 pr-4 text-right">{minutes(dwell)}</td>
                      <td className="py-2.5 text-right text-muted-foreground">{when(best.day, best.minute)} · {number(best.phones * sampling)} oameni</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        );
      default:
        return (
          <Card title={title} note="Raportul fiecărui sponsor acoperă tot festivalul: vizite la standurile lui, cât au stat oamenii în medie și ora de vârf." editing={editing}>
            {sponsors.length ? (
              <ul className="grid gap-3 @2xl:grid-cols-2">
                {sponsors.map((report) => (
                  <SponsorCard key={report.sponsor} report={report} sampling={sampling} onPdf={() => setPrinting(report)} />
                ))}
              </ul>
            ) : (
              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-line px-4 py-5">
                <p className="flex-1 text-sm text-muted-foreground">Niciun sponsor încă. În Setări, la „Puncte pe hartă”, scrie numele firmei lângă standurile ei.</p>
                <Button variant="outline" onClick={onOpenSettings}><Settings2 /> Deschide setările</Button>
              </div>
            )}
          </Card>
        );
    }
  };

  return (
    <Tabs value={tab} onValueChange={setTab} className={`flex flex-col gap-3 p-5 pt-4 ${tab === "ask" ? "h-full" : "min-h-full"}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Analiză</h1>
          <p className="text-sm text-muted-foreground">Din cele 3 zile simulate. Când gateway-ul va păstra istoricul, aici apar datele reale.</p>
        </div>
        <TabsList aria-label="Analiză">
          <TabsTrigger value="reports" className="px-3">Rapoarte</TabsTrigger>
          <TabsTrigger value="ask" className="px-3">Întreabă</TabsTrigger>
        </TabsList>
        <ToggleGroup type="single" variant="outline" value={range} onValueChange={(value) => value && setRange(value)} aria-label="Perioada" className={`ml-auto ${tab === "ask" ? "invisible" : ""}`}>
          <ToggleGroupItem value="all" className="px-3 text-xs data-[state=on]:bg-raised data-[state=on]:text-ink">Tot festivalul</ToggleGroupItem>
          {Array.from({ length: DAYS }, (_, d) => (
            <ToggleGroupItem key={d} value={String(d)} className="px-3 text-xs data-[state=on]:bg-raised data-[state=on]:text-ink">Ziua {d + 1}</ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <TabsContent value="reports" className="flex flex-col gap-3 text-base">
        <div role="toolbar" aria-label="Aranjarea rapoartelor" className="flex flex-wrap items-center gap-2">
          <Button onClick={() => setReportDay(range === "all" ? DAYS - 1 : Number(range))}><NotebookText /> Raportul zilei</Button>
          <Toggle variant="outline" pressed={editing} onPressedChange={setEditing} className="data-[state=on]:bg-raised data-[state=on]:text-ink">
            <Move /> Editează aranjarea
          </Toggle>
          <WidgetMenu hidden={saved.hidden} onHidden={(hidden) => save({ hidden })} />
          <Button variant="outline" onClick={() => save({ layouts: defaultLayouts(WIDGETS), hidden: [] })}><RotateCcw /> Resetează aranjarea</Button>
          <p role="status" className="text-xs text-muted-foreground">{editing ? "Trage cardurile de mâner și redimensionează-le din colțul din dreapta jos." : ""}</p>
        </div>
        <WidgetGrid widgets={WIDGETS} hidden={saved.hidden} layouts={saved.layouts} editing={editing} onLayouts={(layouts) => save({ layouts })} render={render} />
      </TabsContent>

      <TabsContent value="ask" className="flex min-h-[28rem] flex-col text-base max-lg:h-[70dvh]">
        <AnalyticsChat points={points} grid={grid} sampling={sampling} settings={{ level: saved.level, minDays: saved.minDays, growth }} />
      </TabsContent>

      {reportDay !== null && (
        <DayReportDialog
          open
          onOpenChange={(open) => !open && setReportDay(null)}
          day={reportDay}
          onDay={setReportDay}
          report={dayReport({ points, grid, totals, day: reportDay, sampling, alerts, forecast, liveDay, sos, cycles })}
        />
      )}
      {printing && <SponsorPrint report={printing} sampling={sampling} onDone={() => setPrinting(null)} />}
    </Tabs>
  );
}

function DayLegend() {
  return (
    <div className="flex gap-4 text-xs text-muted-foreground">
      {DAY_COLORS.map((color, d) => (
        <span key={d} className="flex items-center gap-1.5"><span className="h-0.5 w-3 rounded-full" style={{ background: color }} />Ziua {d + 1}</span>
      ))}
    </div>
  );
}

/** Meniul „Widgeturi”: arată sau ascunde fiecare card; merge complet din tastatură (Radix DropdownMenu). */
function WidgetMenu({ hidden, onHidden }: { hidden: string[]; onHidden: (hidden: string[]) => void }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button variant="outline"><LayoutGrid /> Widgeturi <span className="text-muted-foreground">{WIDGETS.length - hidden.length}/{WIDGETS.length}</span></Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={6} className="z-50 min-w-56 rounded-lg border border-line bg-popover p-1 text-sm text-popover-foreground shadow-lg">
          <DropdownMenu.Label className="px-2 py-1.5 text-xs text-muted-foreground">Arată pe ecran</DropdownMenu.Label>
          {WIDGETS.map((w) => (
            <DropdownMenu.CheckboxItem
              key={w.id}
              checked={!hidden.includes(w.id)}
              onCheckedChange={(on) => onHidden(on ? hidden.filter((id) => id !== w.id) : [...hidden, w.id])}
              onSelect={(event) => event.preventDefault()}
              className="flex cursor-default items-center gap-2 rounded-md py-1.5 pl-8 pr-2 outline-none data-[highlighted]:bg-raised data-[highlighted]:text-ink relative"
            >
              <DropdownMenu.ItemIndicator className="absolute left-2"><Check size={15} /></DropdownMenu.ItemIndicator>
              {w.title}
            </DropdownMenu.CheckboxItem>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function download(report: Report, sampling: number) {
  const url = URL.createObjectURL(new Blob([reportCsv(report, sampling)], { type: "text/csv;charset=utf-8" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: `nibiru-2026-${slug(report.sponsor)}.csv` });
  link.click();
  URL.revokeObjectURL(url);
}

const slug = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function SponsorCard({ report, sampling, onPdf }: { report: Report; sampling: number; onPdf: () => void }) {
  const most = Math.max(1, ...report.days.map((d) => d.visitors));
  return (
    <li className="flex flex-col gap-4 rounded-lg border border-line bg-ground/50 p-4">
      <header>
        <h3 className="font-semibold">{report.sponsor}</h3>
        <p className="truncate text-xs text-muted-foreground">{report.stands.map((s) => s.name).join(", ")}</p>
      </header>
      <dl className="grid grid-cols-3 gap-3">
        <div><dt className="text-xs text-muted-foreground">Vizite</dt><dd className="text-lg font-semibold">{number(report.visitors * sampling)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Timp mediu</dt><dd className="text-lg font-semibold">{minutes(report.dwell)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Vârf</dt><dd className="text-sm font-semibold leading-7">{when(report.peak.day, report.peak.minute)}</dd></div>
      </dl>
      <ol aria-label="Vizite pe zile" className="flex flex-col gap-1.5">
        {report.days.map((d) => (
          <li key={d.day} className="grid grid-cols-[3.5rem_1fr_4.5rem] items-center gap-2 text-xs">
            <span className="text-muted-foreground">Ziua {d.day + 1}</span>
            <span className="h-1.5 rounded-full bg-raised"><span className="block h-full rounded-full bg-lime" style={{ width: `${(d.visitors / most) * 100}%` }} /></span>
            <span className="text-right">{number(d.visitors * sampling)}</span>
          </li>
        ))}
      </ol>
      <div className="flex gap-2">
        <Button size="sm" onClick={onPdf}><FileDown /> Raport PDF</Button>
        <Button size="sm" variant="outline" onClick={() => download(report, sampling)}><FileSpreadsheet /> Date CSV</Button>
      </div>
    </li>
  );
}

/** Raportul tipărit: pagina albă A4 pe care browser-ul o salvează ca PDF. */
function SponsorPrint({ report, sampling, onDone }: { report: Report; sampling: number; onDone: () => void }) {
  useEffect(() => {
    const title = document.title;
    document.title = `Raport ${report.sponsor} · Nibiru 2026`;
    const done = () => { document.title = title; onDone(); };
    window.addEventListener("afterprint", done, { once: true });
    const timer = setTimeout(() => window.print(), 50);
    return () => { clearTimeout(timer); window.removeEventListener("afterprint", done); document.title = title; };
  }, [report, onDone]);

  return createPortal(
    <article className="print-only bg-white p-0 font-sans text-[12px] text-neutral-900">
      <header className="flex items-end justify-between border-b-2 border-neutral-900 pb-3">
        <div>
          <p className="text-[11px] uppercase tracking-wide text-neutral-500">Raport sponsor · Nibiru 2026 · Costinești</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">{report.sponsor}</h1>
          <p className="mt-1 text-neutral-600">Standuri: {report.stands.map((s) => s.name).join(", ")}</p>
        </div>
        <p className="text-right text-[11px] text-neutral-500">PingPack<br />{new Date().toLocaleDateString("ro-RO", { day: "numeric", month: "long", year: "numeric" })}</p>
      </header>

      <section className="mt-5 grid grid-cols-3 gap-4">
        {[
          ["Vizite, 3 zile", number(report.visitors * sampling)],
          ["Timp mediu la stand", minutes(report.dwell)],
          [`Vârf · ${when(report.peak.day, report.peak.minute)}`, `${number(report.peak.phones * sampling)} oameni`],
        ].map(([label, value]) => (
          <div key={label} className="rounded-md border border-neutral-300 px-3 py-2.5">
            <p className="text-[11px] text-neutral-500">{label}</p>
            <p className="mt-0.5 text-lg font-semibold">{value}</p>
          </div>
        ))}
      </section>

      <h2 className="mt-6 text-sm font-semibold">Oameni la standuri, pe ore</h2>
      <div className="mt-2 flex flex-col gap-3">
        {report.days.map((d) => <PrintCurve key={d.day} label={`Ziua ${d.day + 1}`} series={d.series} sampling={sampling} />)}
      </div>

      <h2 className="mt-6 text-sm font-semibold">Pe zile și pe standuri</h2>
      <table className="mt-2 w-full border-collapse">
        <thead className="text-left text-[11px] text-neutral-500">
          <tr className="border-b border-neutral-300"><th className="py-1.5 font-medium">Ziua</th><th className="py-1.5 font-medium">Stand</th><th className="py-1.5 text-right font-medium">Vizite</th><th className="py-1.5 text-right font-medium">Timp mediu</th><th className="py-1.5 text-right font-medium">Vârf · oameni</th></tr>
        </thead>
        <tbody>
          {report.days.flatMap((d) => d.perStand.map((s) => (
            <tr key={`${d.day}-${s.point.id}`} className="border-b border-neutral-200">
              <td className="py-1.5">Ziua {d.day + 1}</td>
              <td className="py-1.5">{s.point.name}</td>
              <td className="py-1.5 text-right">{number(s.visitors * sampling)}</td>
              <td className="py-1.5 text-right">{minutes(s.dwell)}</td>
              <td className="py-1.5 text-right">{timeLabel(s.peak.minute)} · {number(s.peak.phones * sampling)}</td>
            </tr>
          )))}
        </tbody>
      </table>

      <footer className="mt-6 border-t border-neutral-300 pt-2 text-[10px] leading-relaxed text-neutral-500">
        Cifrele sunt estimate din telefoanele cu PingPack (unul din {sampling} oameni are app-ul) și înmulțite ca să reprezinte tot publicul.
        Vizitele se calculează din oamenii prezenți la stand și timpul mediu stat; cine revine la stand e numărat la fiecare vizită.
        Nu se folosesc date personale: doar numărul de telefoane din jurul standului.
        Acest raport folosește date simulate.
      </footer>
    </article>,
    document.body,
  );
}

function PrintCurve({ label, series, sampling }: { label: string; series: Slot[]; sampling: number }) {
  const max = Math.max(1, ...series.map((s) => s.phones));
  const x = (n: number) => (n / (series.length - 1)) * 600;
  const y = (v: number) => 70 - (v / max) * 64;
  const line = series.map((s, n) => `${n ? "L" : "M"}${x(n).toFixed(1)},${y(s.phones).toFixed(1)}`).join("");
  return (
    <figure className="grid grid-cols-[4rem_1fr_5rem] items-center gap-3">
      <figcaption className="font-medium">{label}</figcaption>
      <svg viewBox="0 0 600 84" className="h-20 w-full" role="img" aria-label={`${label}: maxim ${number(max * sampling)} oameni`}>
        <path d={`${line}L600,70L0,70Z`} fill="#65a30d" fillOpacity="0.15" />
        <path d={line} fill="none" stroke="#4d7c0f" strokeWidth="1.5" />
        {[0, 8, 16, 24, 32, 40, 47].map((n) => (
          <text key={n} x={Math.min(588, Math.max(12, x(n)))} y="83" fontSize="9" textAnchor="middle" fill="#737373">{timeLabel(series[n].minute)}</text>
        ))}
      </svg>
      <p className="text-right text-[11px] text-neutral-500">vârf<br /><span className="text-[13px] font-semibold text-neutral-900">{number(max * sampling)}</span></p>
    </figure>
  );
}
