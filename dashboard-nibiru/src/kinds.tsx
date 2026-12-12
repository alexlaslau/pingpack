import { AudioLines, Beer, Cross, DoorOpen, FerrisWheel, Toilet, Utensils, type LucideIcon } from "lucide-react";
import { KINDS } from "./lib/points.js";
import { LEVELS } from "./lib/heat.js";

export type Kind = keyof typeof KINDS;
export type Point = { id: string; name: string; kind: Kind; lat: number; lon: number; sponsor?: string };
export type Message = { msgId: string; type: string; id: string; path: string[]; lat: number; lon: number; ts: number };

export const KIND_ICONS: Record<Kind, LucideIcon> = {
  stage: AudioLines,
  bar: Beer,
  food: Utensils,
  activity: FerrisWheel,
  wc: Toilet,
  medical: Cross,
  entrance: DoorOpen,
};

export const KIND_PLURAL: Record<Kind, string> = {
  stage: "Scene",
  bar: "Baruri",
  food: "Mâncare",
  activity: "Activități",
  wc: "WC",
  medical: "Medical",
  entrance: "Intrări",
};

export const KIND_ORDER = Object.keys(KINDS) as Kind[];

export const levelColor = (level: (typeof LEVELS)[number]) => `rgb(${level.color.join(" ")})`;

export const number = (value: number) => Math.round(value).toLocaleString("ro-RO");
export const decimal = (value: number) => value.toFixed(1).replace(".", ",");
