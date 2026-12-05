import type { AlertCategory, AlertPriority, AlertStatus, BedStatus, WorkerStatus } from "./constants";

export const BED_STATUS_STYLE: Record<BedStatus, { tile: string; dot: string; chip: string; bar: string }> = {
  available: {
    tile: "border-emerald-200 bg-emerald-50 hover:border-emerald-400 hover:bg-emerald-100/70",
    dot: "bg-emerald-500",
    chip: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    bar: "bg-emerald-500",
  },
  occupied: {
    tile: "border-sky-200 bg-sky-50 hover:border-sky-400 hover:bg-sky-100/70",
    dot: "bg-sky-500",
    chip: "bg-sky-50 text-sky-700 ring-sky-600/20",
    bar: "bg-sky-500",
  },
  maintenance: {
    tile: "border-amber-200 bg-amber-50 hover:border-amber-400 hover:bg-amber-100/70 [background-image:repeating-linear-gradient(135deg,transparent_0_8px,rgba(245,158,11,0.08)_8px_16px)]",
    dot: "bg-amber-500",
    chip: "bg-amber-50 text-amber-800 ring-amber-600/20",
    bar: "bg-amber-500",
  },
  reserved: {
    tile: "border-violet-200 bg-violet-50 hover:border-violet-400 hover:bg-violet-100/70",
    dot: "bg-violet-500",
    chip: "bg-violet-50 text-violet-700 ring-violet-600/20",
    bar: "bg-violet-500",
  },
};

export const PRIORITY_STYLE: Record<AlertPriority, string> = {
  critical: "bg-rose-600 text-snow ring-rose-700/30",
  high: "bg-orange-100 text-orange-800 ring-orange-600/20",
  medium: "bg-yellow-50 text-yellow-800 ring-yellow-600/20",
  low: "bg-stone-100 text-stone-700 ring-stone-500/20",
};

export const PRIORITY_EDGE: Record<AlertPriority, string> = {
  critical: "border-s-rose-600",
  high: "border-s-orange-500",
  medium: "border-s-yellow-400",
  low: "border-s-stone-300",
};

export const ALERT_STATUS_STYLE: Record<AlertStatus, string> = {
  open: "bg-rose-50 text-rose-700 ring-rose-600/20",
  in_progress: "bg-blue-50 text-blue-700 ring-blue-600/20",
  resolved: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
};

export const WORKER_STATUS_STYLE: Record<WorkerStatus, string> = {
  active: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  on_leave: "bg-amber-50 text-amber-800 ring-amber-600/20",
  transferred: "bg-violet-50 text-violet-700 ring-violet-600/20",
  checked_out: "bg-stone-100 text-stone-600 ring-stone-500/20",
};

/** 3dicons artwork per alert category (files in /public/illustrations/3dicons). */
export const CATEGORY_ICON: Record<AlertCategory, Icon3dName> = {
  plumbing: "bucket",
  electrical: "flash",
  hvac: "sun",
  furniture: "locker",
  other: "tool",
};

export const ICON_3D_NAMES = [
  "bell", "boy", "bucket", "bulb", "calender", "chart", "clock", "fire", "flash", "girl", "key", "lock",
  "locker", "map-pin", "megaphone", "moon", "setting", "sun", "tick", "tool", "travel",
] as const;
export type Icon3dName = (typeof ICON_3D_NAMES)[number];

export const UNDRAW_NAMES = [
  "construction-workers", "maintenance", "completed", "no-data", "server-down", "people-search",
  "page-not-found", "houses", "well-done",
] as const;
export type UndrawName = (typeof UNDRAW_NAMES)[number];

export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}
