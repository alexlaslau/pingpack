import { useState, type ReactNode } from "react";
import { ImageUp, MapPin, RotateCcw, Trash } from "lucide-react";
import { KINDS } from "./lib/points.js";
import { toMeters } from "./lib/heat.js";
import type { Geo, Pair } from "./geo";
import { KIND_ICONS, KIND_ORDER, number, type Kind, type Point } from "./kinds";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Slider } from "@/components/ui/slider";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-line px-5 py-5">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

type Props = {
  open: boolean;
  onClose: () => void;
  simulating: boolean;
  phones: number;
  onPhones: (value: number) => void;
  speed: number;
  onSpeed: (value: number) => void;
  onConcert: (stageId: string) => void;
  sampling: number;
  onSampling: (value: number) => void;
  points: Point[];
  onPlacePoint: (draft: { name: string; kind: Kind }) => void;
  onRemovePoint: (id: string) => void;
  onSponsor: (id: string, sponsor: string) => void;
  onResetPoints: () => void;
  official: boolean;
  onImage: (file: File) => void;
  onOfficial: () => void;
  imageNote: string;
};

export function Settings(props: Props) {
  const [phones, setPhones] = useState(props.phones);
  const stages = props.points.filter((point) => point.kind === "stage");
  const [stage, setStage] = useState("");
  const [kind, setKind] = useState<Kind>("bar");

  return (
    <Sheet open={props.open} onOpenChange={(open) => !open && props.onClose()}>
      <SheetContent className="w-[min(400px,100vw)] gap-0 overflow-y-auto border-line bg-panel p-0 sm:max-w-[400px]">
        <SheetHeader className="px-5 py-4">
          <SheetTitle>Setări</SheetTitle>
          <SheetDescription>Pregătirea festivalului și simularea.</SheetDescription>
        </SheetHeader>

        {props.simulating && (
          <Section title="Simulare">
            <div className="flex flex-col gap-2.5">
              <Label className="flex justify-between font-normal text-muted-foreground">Telefoane cu app <output className="font-semibold text-ink">{number(phones)}</output></Label>
              <Slider min={200} max={6000} step={100} value={[phones]} onValueChange={([value]) => setPhones(value)} onValueCommit={([value]) => props.onPhones(value)} aria-label="Telefoane cu app" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label className="font-normal text-muted-foreground">Viteză</Label>
              <Select value={String(props.speed)} onValueChange={(value) => props.onSpeed(Number(value))}>
                <SelectTrigger className="w-full" aria-label="Viteză"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1× (timp real)</SelectItem>
                  <SelectItem value="5">5×</SelectItem>
                  <SelectItem value="20">20×</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {stages.length ? (
              <div className="flex items-end gap-2">
                <div className="flex flex-1 flex-col gap-1.5">
                  <Label className="font-normal text-muted-foreground">Concert la</Label>
                  <Select value={stage || stages[0].id} onValueChange={setStage}>
                    <SelectTrigger className="w-full" aria-label="Concert la"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {stages.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <Button onClick={() => props.onConcert(stage || stages[0].id)}>Pornește concertul</Button>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Pune întâi o scenă pe hartă, la „Puncte pe hartă”.</p>
            )}
          </Section>
        )}

        <Section title="Câți oameni au app-ul">
          <div className="flex items-center gap-2 text-sm">
            <Label htmlFor="sampling" className="font-normal">Unul din</Label>
            <Input id="sampling" type="number" min={1} max={50} value={props.sampling} onChange={(e) => e.target.checkValidity() && props.onSampling(e.target.valueAsNumber)} className="w-20" />
            oameni are app-ul
          </div>
          <p className="text-sm text-muted-foreground">Fiecare telefon ține loc de atâția oameni în toate cifrele.</p>
        </Section>

        <Section title="Puncte pe hartă">
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              props.onPlacePoint({ name: form.pointName.value.trim(), kind });
              form.reset();
            }}
          >
            <Input name="pointName" required maxLength={30} placeholder="Nume, ex. Bar Est" aria-label="Numele punctului" className="min-w-0 flex-1" />
            <Select value={kind} onValueChange={(value) => setKind(value as Kind)}>
              <SelectTrigger aria-label="Tipul punctului"><SelectValue /></SelectTrigger>
              <SelectContent>
                {KIND_ORDER.map((k) => <SelectItem key={k} value={k}>{KINDS[k].label}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button size="icon" aria-label="Pune pe hartă" title="Pune pe hartă"><MapPin /></Button>
          </form>
          <p className="text-sm text-muted-foreground">Scrie numele firmei la standurile unui sponsor; raportul lui apare în Analiză.</p>
          <ul className="-mx-1 max-h-72 overflow-y-auto">
            {props.points.map((point) => {
              const Icon = KIND_ICONS[point.kind];
              return (
                <li key={point.id} className="flex items-center gap-2.5 rounded-lg px-1 py-1 text-sm hover:bg-raised">
                  <Icon size={15} className="text-muted-foreground" />
                  <span className="flex-1 truncate">{point.name}</span>
                  <Input value={point.sponsor ?? ""} onChange={(e) => props.onSponsor(point.id, e.target.value)} maxLength={40} placeholder="Sponsor" aria-label={`Sponsorul de la ${point.name}`} className="h-7 w-28 px-2 text-xs" />
                  <Button variant="ghost" size="icon-sm" onClick={() => props.onRemovePoint(point.id)} aria-label={`Șterge ${point.name}`} className="text-faint hover:text-sos"><Trash /></Button>
                </li>
              );
            })}
          </ul>
          <Button variant="outline" onClick={props.onResetPoints} className="self-start"><RotateCcw /> Revino la punctele inițiale</Button>
        </Section>

        <Section title="Harta">
          <p className="text-sm text-muted-foreground">{props.official ? "Folosești harta oficială Nibiru 2026." : "Folosești o imagine încărcată de tine."} Poți pune altă imagine (planul festivalului); o potrivești dând click pe 3 puncte cunoscute.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <label className="cursor-pointer">
                <ImageUp /> Încarcă imagine
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; if (file) props.onImage(file); e.target.value = ""; }} />
              </label>
            </Button>
            <Button variant="outline" onClick={props.onOfficial} disabled={props.official}><RotateCcw /> Harta oficială</Button>
          </div>
          {props.imageNote && <p role="status" className="text-sm text-risk">{props.imageNote}</p>}
        </Section>
      </SheetContent>
    </Sheet>
  );
}

/** Cele 3 puncte cele mai depărtate între ele: potrivirea iese mai precisă. */
export function fitTargets(points: Point[]) {
  if (points.length < 3) return [];
  const origin = points[0];
  const m = points.map((point) => ({ point, ...toMeters(point, origin) }));
  let best: typeof m = [];
  let bestArea = 0;
  for (let a = 0; a < m.length; a++)
    for (let b = a + 1; b < m.length; b++)
      for (let c = b + 1; c < m.length; c++) {
        const area = Math.abs((m[b].x - m[a].x) * (m[c].y - m[a].y) - (m[c].x - m[a].x) * (m[b].y - m[a].y));
        if (area > bestArea) [bestArea, best] = [area, [m[a], m[b], m[c]]];
      }
  return best.map(({ point }) => point);
}

export function FitDialog({ src, targets, onDone, onCancel }: { src: string; targets: Point[]; onDone: (pairs: Pair[]) => void; onCancel: () => void }) {
  const [pairs, setPairs] = useState<Pair[]>([]);
  const target = targets[pairs.length];
  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="max-h-[92dvh] w-[min(1100px,94vw)] gap-3 border-line bg-panel sm:max-w-[1100px]">
        <DialogHeader>
          <DialogTitle>Potrivește imaginea: punctul {pairs.length + 1} din 3</DialogTitle>
          <DialogDescription>
            Dă click în imagine exact pe <strong className="text-lime">{target?.name}</strong> ({target && KINDS[target.kind].label.toLowerCase()}).
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[72dvh] overflow-auto rounded-lg">
          <img
            src={src}
            alt={`Planul festivalului; click pe ${target?.name}`}
            className="block w-full cursor-crosshair"
            onClick={(event) => {
              const image = event.currentTarget;
              const rect = image.getBoundingClientRect();
              const geo: Geo = target;
              const next = [...pairs, { u: ((event.clientX - rect.left) / rect.width) * image.naturalWidth, v: ((event.clientY - rect.top) / rect.height) * image.naturalHeight, lat: geo.lat, lon: geo.lon }];
              if (next.length === 3) onDone(next);
              else setPairs(next);
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
