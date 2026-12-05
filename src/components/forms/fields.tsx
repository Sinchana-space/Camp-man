"use client";

import type { ReactNode } from "react";
import { useT } from "@/i18n/client";
import type { CampTreeNode } from "@/lib/types";
import { cx } from "@/lib/ui-styles";
import { Spinner } from "../ui";

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cx("block", className)}>
      <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-500">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-stone-500">{hint}</span> : null}
    </label>
  );
}

/** Like Field, but for groups of buttons (a <label> must wrap a single control). */
export function FieldGroup({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <fieldset className={cx("block min-w-0", className)}>
      <legend className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-500">{label}</legend>
      {children}
    </fieldset>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700 ring-1 ring-rose-600/20">
      {message}
    </p>
  );
}

export function FormActions({
  pending,
  submitLabel,
  onCancel,
  variant = "primary",
}: {
  pending: boolean;
  submitLabel: string;
  onCancel: () => void;
  variant?: "primary" | "brand" | "danger";
}) {
  const t = useT();
  const cls = variant === "danger" ? "btn-danger" : variant === "brand" ? "btn-brand" : "btn-primary";
  return (
    <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
      <button type="button" className="btn-secondary" onClick={onCancel} disabled={pending}>
        {t("common.cancel")}
      </button>
      <button type="submit" className={cls} disabled={pending}>
        {pending ? <Spinner /> : null}
        {submitLabel}
      </button>
    </div>
  );
}

export interface BedSelection {
  campId: string;
  roomId: string;
  bedId: string;
}

interface CascadingBedPickerProps {
  tree: CampTreeNode[];
  value: BedSelection;
  onChange: (next: BedSelection) => void;
  /** "assign": only active camps/rooms and available beds, all required. "alert": room & bed optional. */
  mode: "assign" | "alert";
  lockCamp?: boolean;
  lockAll?: boolean;
}

/** Camp -> Room -> Bed selects; each level resets the ones below it. */
export function CascadingBedPicker({ tree, value, onChange, mode, lockCamp, lockAll }: CascadingBedPickerProps) {
  const t = useT();
  const assign = mode === "assign";
  const camps = assign ? tree.filter((c) => c.status === "active" || c.id === value.campId) : tree;
  const camp = tree.find((c) => c.id === value.campId);
  const rooms = (camp?.rooms ?? []).filter(
    (r) => !assign || r.id === value.roomId || (r.status === "active" && r.beds.some((b) => b.status === "available")),
  );
  const room = camp?.rooms.find((r) => r.id === value.roomId);
  const beds = (room?.beds ?? []).filter((b) => !assign || b.status === "available" || b.id === value.bedId);
  const availableIn = (beds: { status: string }[]) => beds.filter((b) => b.status === "available").length;

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Field label={t("field.camp")}>
        <select
          className="field"
          value={value.campId}
          required
          disabled={lockCamp || lockAll}
          onChange={(e) => onChange({ campId: e.target.value, roomId: "", bedId: "" })}
        >
          <option value="">{t("picker.selectCamp")}</option>
          {camps.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} · {c.name}
              {assign ? ` (${t("picker.free", { n: c.rooms.reduce((n, r) => n + (r.status === "active" ? availableIn(r.beds) : 0), 0) })})` : ""}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t("field.room")}>
        <select
          className="field"
          value={value.roomId}
          required={assign}
          disabled={!camp || lockAll}
          onChange={(e) => onChange({ ...value, roomId: e.target.value, bedId: "" })}
        >
          <option value="">{assign ? t("picker.selectRoom") : t("picker.wholeCamp")}</option>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {t("picker.roomOption", { room: r.roomNumber, floor: r.floor })}
              {r.status === "maintenance" ? ` (${t("roomStatus.maintenance")})` : assign ? ` (${t("picker.free", { n: availableIn(r.beds) })})` : ""}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t("field.bed")}>
        <select
          className="field"
          value={value.bedId}
          required={assign}
          disabled={!room || lockAll}
          onChange={(e) => onChange({ ...value, bedId: e.target.value })}
        >
          <option value="">{assign ? t("picker.selectBed") : t("picker.wholeRoom")}</option>
          {beds.map((b) => (
            <option key={b.id} value={b.id}>
              {b.bedCode}
              {assign ? "" : ` (${t(`bedStatus.${b.status}` as const)})`}
            </option>
          ))}
        </select>
      </Field>
      {assign && camp && rooms.length === 0 ? (
        <p className="text-sm text-amber-700 sm:col-span-3">{t("picker.noneFree", { camp: camp.name })}</p>
      ) : null}
    </div>
  );
}
