import { useId } from "react";
import { Clock, Radio } from "lucide-react";
import { DAYS, DAY_MINUTES, STEP_MINUTES, timeLabel } from "./lib/history.js";
import { number } from "./kinds";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

type Slot = { minute: number; value: number };
type ConcertSet = { pointId: string; start: number; end: number; name: string };

const X = (minute: number) => (minute / DAY_MINUTES) * 100;
const HOUR_TICKS = [0, 120, 240, 360, 480, 600, 720];

export function AreaChart({ series, cursor, className = "" }: { series: Slot[]; cursor: number | null; className?: string }) {
  const gradient = useId();
  const max = Math.max(1, ...series.map((slot) => slot.value)) * 1.08;
  const y = (value: number) => 100 - (value / max) * 100;
  const line = series.map((slot, n) => `${n ? "L" : "M"}${X(slot.minute + STEP_MINUTES / 2)},${y(slot.value)}`).join(" ");
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={`block overflow-visible ${className}`} aria-hidden>
      <defs>
        <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--color-lime)" stopOpacity="0.32" />
          <stop offset="1" stopColor="var(--color-lime)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[25, 50, 75].map((g) => <line key={g} x1="0" x2="100" y1={g} y2={g} stroke="var(--color-line)" strokeWidth="1" vectorEffect="non-scaling-stroke" strokeDasharray="2 4" />)}
      {series.length > 0 && <path d={`${line} L${X(DAY_MINUTES - STEP_MINUTES / 2)},100 L${X(STEP_MINUTES / 2)},100 Z`} fill={`url(#${gradient})`} />}
      <path d={line} fill="none" stroke="var(--color-lime)" strokeWidth="1.75" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      {cursor !== null && <line x1={X(cursor)} x2={X(cursor)} y1="0" y2="100" stroke="var(--color-ink)" strokeWidth="1.25" vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

type PanelProps = {
  series: Slot[];
  sets: ConcertSet[];
  day: number;
  onDay: (day: number) => void;
  replay: number | null;
  onScrub: (minute: number) => void;
  onLive: () => void;
  scope: string;
};

export function TrafficPanel({ series, sets, day, onDay, replay, onScrub, onLive, scope }: PanelProps) {
  const max = Math.max(0, ...series.map((slot) => slot.value));
  const atCursor = replay === null ? null : series.find((slot) => slot.minute === replay)?.value ?? 0;
  return (
    <section aria-labelledby="traffic-title" className="flex h-full flex-col gap-3 rounded-xl border border-line bg-panel px-4 pb-3 pt-3">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 id="traffic-title" className="text-sm font-semibold">Trafic</h2>
        <p className="text-xs text-muted-foreground">{scope} · oameni estimați · <span className="text-faint">simulare</span></p>
        <div className="ml-auto flex items-center gap-2">
          <ToggleGroup type="single" variant="outline" size="sm" value={String(day)} onValueChange={(value) => value && onDay(Number(value))} aria-label="Ziua">
            {Array.from({ length: DAYS }, (_, d) => (
              <ToggleGroupItem key={d} value={String(d)} className="px-3 text-xs data-[state=on]:bg-raised data-[state=on]:text-ink">Ziua {d + 1}</ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Button variant="outline" size="sm" onClick={onLive} disabled={replay === null} className="text-xs font-semibold disabled:border-lime/40 disabled:text-lime disabled:opacity-100">
            <Radio /> {replay === null ? "Acum" : "Înapoi la acum"}
          </Button>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[3.25rem_1fr] grid-rows-[1fr_auto_auto] gap-x-2">
        <div className="flex flex-col justify-between py-0.5 text-right text-[11px] text-faint">
          <span>{number(max)}</span>
          <span>{number(max / 2)}</span>
          <span>0</span>
        </div>
        <div className="relative min-h-0">
          <AreaChart series={series} cursor={replay} className="h-full w-full" />
          {replay !== null && (
            <p className="pointer-events-none absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-0.5 text-xs font-semibold text-ground" style={{ left: `clamp(3rem, ${X(replay)}%, calc(100% - 3rem))` }}>
              {timeLabel(replay)} · {number(atCursor ?? 0)}
            </p>
          )}
        </div>
        <span />
        <div className="relative mt-1 h-3" aria-label="Concerte">
          {sets.map((set) => (
            <Tooltip key={`${set.pointId}-${set.start}`}>
              <TooltipTrigger asChild>
                <span className="absolute top-0.5 h-1.5 rounded-full bg-chart-2" style={{ left: `${X(set.start)}%`, width: `${X(set.end - set.start)}%` }} />
              </TooltipTrigger>
              <TooltipContent>{set.name} · {timeLabel(set.start)}–{timeLabel(set.end)}</TooltipContent>
            </Tooltip>
          ))}
        </div>
        <span className="self-center text-right text-[11px] text-faint"><Clock size={12} className="ml-auto" aria-label="Ora" /></span>
        <div className="relative">
          <Slider
            min={0}
            max={DAY_MINUTES - STEP_MINUTES}
            step={STEP_MINUTES}
            value={[replay ?? DAY_MINUTES - STEP_MINUTES]}
            onValueChange={([value]) => onScrub(value)}
            aria-label="Ora pentru reluarea hărții"
            aria-valuetext={replay === null ? "acum" : timeLabel(replay)}
            className="py-1.5"
          />
          <div className="relative h-4 text-[11px] text-faint">
            {HOUR_TICKS.map((minute) => (
              <span key={minute} className="absolute -translate-x-1/2" style={{ left: `${X(minute)}%` }}>{timeLabel(minute)}</span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
