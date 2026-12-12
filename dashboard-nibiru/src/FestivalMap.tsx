import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Maximize2, Minus, Plus } from "lucide-react";
import { buildCells, fromMeters } from "./lib/heat.js";
import { KINDS } from "./lib/points.js";
import type { Geo, Projection } from "./geo";
import { KIND_ICONS, type Message, type Point } from "./kinds";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export type Cell = { i: number; j: number; size: number; density: number; level: { label: string; max: number; color: number[] } };
type View = { s: number; x: number; y: number };

const MAX_ZOOM = 5;
const CANVAS_SCALE = 2;
// Mărimea celulei după cât de aproape e zoom-ul (1 = toată harta); pragul de K-anonimitate rămâne același.
const cellSizeFor = (zoom: number) => (zoom >= 3.2 ? 6 : zoom >= 2 ? 10 : 15);

type Props = {
  src: string;
  projection: Projection;
  origin: Geo;
  positions: Geo[];
  sampling: number;
  points: Point[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  sos: Message[];
  sosPaths: Geo[][];
  placing: boolean;
  onPlace: (geo: Geo) => void;
  focus: { geo: Geo; at: number } | null;
  onSize?: (size: { w: number; h: number }) => void;
  children?: ReactNode;
};

export function FestivalMap({ src, projection, origin, positions, sampling, points, selectedId, onSelect, sos, sosPaths, placing, onPlace, focus, onSize, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<{ w: number; h: number } | null>(null);
  const [frame, setFrame] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View>({ s: 1, x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  const fit = image && frame.w ? Math.min(frame.w / image.w, frame.h / image.h) : 1;
  const cellSize = cellSizeFor(view.s / fit);
  const cells = useMemo(() => buildCells(positions, origin, sampling, cellSize) as Cell[], [positions, origin, sampling, cellSize]);

  // Harta nu iese din imagine: pe axa mai mică decât cadrul rămâne centrată.
  const clamp = ({ s, x, y }: View): View => {
    if (!image) return { s, x, y };
    s = Math.min(fit * MAX_ZOOM, Math.max(fit, s));
    const w = image.w * s;
    const h = image.h * s;
    return {
      s,
      x: w <= frame.w ? (frame.w - w) / 2 : Math.min(0, Math.max(frame.w - w, x)),
      y: h <= frame.h ? (frame.h - h) / 2 : Math.min(0, Math.max(frame.h - h, y)),
    };
  };

  const zoomAt = (factor: number, at = { x: frame.w / 2, y: frame.h / 2 }) =>
    setView((current) => {
      const s = Math.min(fit * MAX_ZOOM, Math.max(fit, current.s * factor));
      return clamp({ s, x: at.x - ((at.x - current.x) * s) / current.s, y: at.y - ((at.y - current.y) * s) / current.s });
    });

  useLayoutEffect(() => {
    const element = box.current!;
    const observer = new ResizeObserver(() => setFrame({ w: element.clientWidth, h: element.clientHeight }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const fitted = useRef(false);
  useEffect(() => {
    if (!image || !frame.w) return;
    if (fitted.current) setView((current) => clamp(current));
    else setView(clamp({ s: fit, x: 0, y: 0 }));
    fitted.current = true;
  }, [image, frame.w, frame.h]);

  useEffect(() => {
    if (!focus || !image) return;
    const at = projection.toImage(focus.geo);
    const s = Math.max(view.s, fit * 2.5);
    setView(clamp({ s, x: frame.w / 2 - at.x * s, y: frame.h / 2 - at.y * s }));
  }, [focus]);

  useEffect(() => {
    const element = box.current!;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      zoomAt(Math.exp(-event.deltaY * 0.0015), { x: event.clientX - rect.left, y: event.clientY - rect.top });
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  });

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context || !image) return;
    context.setTransform(CANVAS_SCALE, 0, 0, CANVAS_SCALE, 0, 0);
    context.clearRect(0, 0, image.w, image.h);
    if (!cells.length) return;
    const corner = (i: number, j: number) => projection.toImage(fromMeters({ x: i * cellSize, y: j * cellSize }, origin));
    const a = corner(0, 0);
    const b = corner(1, 0);
    const radius = Math.hypot(b.x - a.x, b.y - a.y) * 1.3;
    // de la cel mai liber la cel mai aglomerat, ca pericolul să rămână deasupra
    for (const cell of [...cells].reverse()) {
      const center = corner(cell.i + 0.5, cell.j + 0.5);
      const rgb = cell.level.color.join(" ");
      const glow = context.createRadialGradient(center.x, center.y, 0, center.x, center.y, radius);
      glow.addColorStop(0, `rgb(${rgb} / ${Math.min(0.95, 0.55 + cell.density / 10)})`);
      glow.addColorStop(0.55, `rgb(${rgb} / 0.35)`);
      glow.addColorStop(1, `rgb(${rgb} / 0)`);
      context.fillStyle = glow;
      context.fillRect(center.x - radius, center.y - radius, radius * 2, radius * 2);
    }
  }, [cells, image, projection, origin, cellSize]);

  const toScreen = (geo: Geo) => {
    const p = projection.toImage(geo);
    return { x: p.x * view.s + view.x, y: p.y * view.s + view.y };
  };

  return (
    <div
      ref={box}
      className={`relative h-full w-full touch-none select-none overflow-hidden bg-ground ${placing ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"}`}
      onPointerDown={(event) => {
        if ((event.target as HTMLElement).closest("[data-ui]")) return;
        drag.current = { x: event.clientX, y: event.clientY, moved: false };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const current = drag.current;
        if (!current) return;
        const dx = event.clientX - current.x;
        const dy = event.clientY - current.y;
        if (!current.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
        current.moved = true;
        current.x = event.clientX;
        current.y = event.clientY;
        setView((v) => clamp({ s: v.s, x: v.x + dx, y: v.y + dy }));
      }}
      onPointerUp={(event) => {
        const wasClick = drag.current && !drag.current.moved;
        drag.current = null;
        if (!wasClick) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const pixel = { x: (event.clientX - rect.left - view.x) / view.s, y: (event.clientY - rect.top - view.y) / view.s };
        if (placing) onPlace(projection.toGeo(pixel));
        else onSelect(null);
      }}
    >
      <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})`, width: image?.w, height: image?.h }}>
        <img
          src={src}
          alt="Harta oficială Nibiru 2026"
          draggable={false}
          className="block max-w-none [filter:invert(0.9)_hue-rotate(180deg)_saturate(0.4)_brightness(0.8)_contrast(0.95)]"
          onLoad={(event) => {
            const size = { w: event.currentTarget.naturalWidth, h: event.currentTarget.naturalHeight };
            setImage(size);
            onSize?.(size);
          }}
        />
        {image && <canvas ref={canvas} width={image.w * CANVAS_SCALE} height={image.h * CANVAS_SCALE} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />}
      </div>

      <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
        {sosPaths.map((path, n) => (
          <polyline key={n} points={path.map((geo) => { const p = toScreen(geo); return `${p.x},${p.y}`; }).join(" ")} fill="none" stroke="var(--color-sos)" strokeWidth={2} strokeDasharray="5 5" />
        ))}
      </svg>

      {image && points.map((point) => {
        const p = toScreen(point);
        const Icon = KIND_ICONS[point.kind];
        const selected = point.id === selectedId;
        return (
          <button
            key={point.id}
            type="button"
            data-ui
            onClick={() => onSelect(selected ? null : point.id)}
            aria-pressed={selected}
            aria-label={`${point.name}, ${KINDS[point.kind].label}`}
            className="group absolute left-0 top-0"
            style={{ transform: `translate(${p.x}px, ${p.y}px)` }}
          >
            <span
              className={`absolute grid size-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border shadow-[0_2px_8px_rgb(0_0_0/0.5)] transition-[transform,background-color] duration-150 ease-out group-hover:scale-110 ${selected ? "scale-110 border-lime bg-lime text-lime-ink" : "border-white/15 bg-panel/90 text-ink"}`}
            >
              <Icon size={14} strokeWidth={2.2} />
            </span>
            <span className={`absolute left-5 top-0 -translate-y-1/2 whitespace-nowrap rounded-md bg-ground/90 px-2 py-0.5 text-xs font-medium text-ink transition-opacity duration-150 ${selected ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"}`}>
              {point.name}
            </span>
          </button>
        );
      })}

      {image && sos.map((alert) => {
        const p = toScreen(alert);
        return (
          <div key={alert.msgId} className="pointer-events-none absolute left-0 top-0" style={{ transform: `translate(${p.x}px, ${p.y}px)` }}>
            <span className="sos-ring absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sos" />
            <span className="absolute grid h-6 min-w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-sos px-1.5 text-[11px] font-bold text-white">SOS</span>
          </div>
        );
      })}

      <p data-ui aria-live="polite" className="absolute bottom-4 left-[4.5rem] rounded-md border border-line bg-panel/95 px-2 py-1 text-xs text-muted-foreground">
        Heatmap: celule de {cellSize} m
      </p>
      <div data-ui className="absolute bottom-4 left-4 flex flex-col overflow-hidden rounded-lg border border-line bg-panel/95 shadow-[0_4px_16px_rgb(0_0_0/0.4)]">
        {[
          { label: "Mărește", icon: Plus, run: () => zoomAt(1.5) },
          { label: "Micșorează", icon: Minus, run: () => zoomAt(1 / 1.5) },
          { label: "Toată harta", icon: Maximize2, run: () => setView(clamp({ s: fit, x: 0, y: 0 })) },
        ].map(({ label, icon: Icon, run }) => (
          <Tooltip key={label}>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" onClick={run} aria-label={label} className="size-9 rounded-none text-muted-foreground [&+button]:border-t [&+button]:border-line">
                <Icon />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">{label}</TooltipContent>
          </Tooltip>
        ))}
      </div>
      {children}
    </div>
  );
}
