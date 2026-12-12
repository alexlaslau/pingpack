// Grila editabilă a ecranului Analiză: carduri mutate și redimensionate cu react-grid-layout, doar în modul „Editează aranjarea”.
import { useEffect, useId, useState } from "react";
import { Responsive, useContainerWidth, type Layout, type LayoutItem, type ResponsiveLayouts } from "react-grid-layout";
import { ChevronDown, GripVertical, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";

export type Widget = { id: string; title: string; lg: { x: number; y: number; w: number; h: number }; small: number };

const BREAKPOINTS = { lg: 1100, md: 640, sm: 0 };
const COLS = { lg: 12, md: 6, sm: 1 };
const KEY = "nibiru.analysis.v1";

/** Aranjarea implicită: pe ecran lat cea din `lg`, pe ecrane înguste cardurile unul sub altul. */
export function defaultLayouts(widgets: Widget[]): ResponsiveLayouts {
  const stacked = (cols: number) => {
    let y = 0;
    return widgets.map((w) => { const item = { i: w.id, x: 0, y, w: cols, h: w.small }; y += w.small; return item; });
  };
  return { lg: widgets.map((w) => ({ i: w.id, ...w.lg })), md: stacked(COLS.md), sm: stacked(COLS.sm) };
}

/** Starea salvată a ecranului (aranjare, carduri ascunse, setări), cu valorile implicite pentru ce lipsește. */
export function useSaved<T extends object>(defaults: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
      return saved && typeof saved === "object" ? { ...defaults, ...saved } : defaults;
    } catch {
      return defaults;
    }
  });
  useEffect(() => localStorage.setItem(KEY, JSON.stringify(value)), [value]);
  return [value, setValue] as const;
}

/** Cardurile vizibile au mereu o poziție: un card reafișat (sau unul nou) pornește de la poziția implicită. */
function complete(saved: ResponsiveLayouts, fallback: ResponsiveLayouts, visible: string[]): ResponsiveLayouts {
  return Object.fromEntries(Object.keys(COLS).map((bp) => {
    const mine: Layout = Array.isArray(saved?.[bp]) ? saved[bp] : [];
    const items = visible.map((id) => mine.find((item) => item.i === id) ?? fallback[bp]!.find((item) => item.i === id)!) as LayoutItem[];
    return [bp, items];
  }));
}

export function WidgetGrid({ widgets, hidden, layouts, editing, onLayouts, render }: {
  widgets: Widget[];
  hidden: string[];
  layouts: ResponsiveLayouts;
  editing: boolean;
  onLayouts: (layouts: ResponsiveLayouts) => void;
  render: (id: string) => React.ReactNode;
}) {
  const { width, containerRef, mounted } = useContainerWidth();
  const visible = widgets.filter((w) => !hidden.includes(w.id)).map((w) => w.id);
  return (
    <div ref={containerRef} className={editing ? "widget-grid-editing" : undefined}>
      {mounted && (
        <Responsive
          width={width}
          breakpoints={BREAKPOINTS}
          cols={COLS}
          rowHeight={32}
          margin={[12, 12]}
          containerPadding={[0, 0]}
          layouts={complete(layouts, defaultLayouts(widgets), visible)}
          dragConfig={{ enabled: editing, handle: ".widget-handle" }}
          resizeConfig={{ enabled: editing, handles: ["se"] }}
          onLayoutChange={(_, all) => editing && onLayouts({ ...layouts, ...all })}
        >
          {visible.map((id) => <div key={id}>{render(id)}</div>)}
        </Responsive>
      )}
    </div>
  );
}

/** Cardul unui widget: titlu, mâner de mutat (doar la editare) și o zonă „Setări” care se deschide. */
export function Card({ title, note, editing, settings, children }: { title: string; note?: string; editing: boolean; settings?: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  return (
    <section aria-label={title} className={`flex h-full flex-col gap-3 overflow-hidden rounded-xl border bg-panel p-4 ${editing ? "border-dashed border-faint" : "border-line"}`}>
      <header className="flex items-start gap-2">
        {editing && (
          <span className="widget-handle -ml-1 mt-0.5 cursor-grab rounded text-muted-foreground hover:text-ink active:cursor-grabbing" title="Trage ca să muți cardul">
            <GripVertical size={16} aria-hidden />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">{title}</h2>
          {note && <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>}
        </div>
        {settings && (
          <Button variant="ghost" size="sm" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
            <SlidersHorizontal /> Setări <ChevronDown className={open ? "rotate-180" : ""} />
          </Button>
        )}
      </header>
      {settings && open && <div id={panel} className="grid shrink-0 gap-3 rounded-lg border border-line bg-ground/50 p-3">{settings}</div>}
      <div className="@container min-h-0 flex-1 overflow-auto">{children}</div>
    </section>
  );
}
