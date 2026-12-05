"use client";

import { useState, useTransition, type FormEvent } from "react";
import { updateBedStatus } from "@/actions/camp-actions";
import { useT } from "@/i18n/client";
import { MANUAL_BED_STATUSES, type BedStatus, type ManualBedStatus } from "@/lib/constants";
import { BED_STATUS_STYLE, cx } from "@/lib/ui-styles";
import { useToast } from "../toaster";
import { Field, FormActions, FormError } from "./fields";

interface BedStatusFormProps {
  bed: { id: string; bedCode: string; status: BedStatus; notes: string | null };
  onDone: () => void;
  onCancel: () => void;
}

export function BedStatusForm({ bed, onDone, onCancel }: BedStatusFormProps) {
  const toast = useToast();
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<ManualBedStatus>(bed.status === "occupied" ? "available" : bed.status);
  const [notes, setNotes] = useState(bed.notes ?? "");

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await updateBedStatus({ bedId: bed.id, status, notes });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(t("toast.bedSet", { bed: bed.bedCode, status: t(`bedStatus.${status}` as const) }));
      onDone();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label={t("bedForm.status")}>
        {MANUAL_BED_STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={status === s}
            onClick={() => setStatus(s)}
            className={cx(
              "rounded-2xl border p-3 text-start transition",
              status === s ? "border-ink ring-2 ring-ink/15" : "border-stone-200 hover:bg-stone-50",
            )}
          >
            <span className="flex items-center gap-2 text-sm font-semibold">
              <span className={cx("size-2.5 rounded-full", BED_STATUS_STYLE[s].dot)} />
              {t(`bedStatus.${s}` as const)}
            </span>
            <span className="mt-1 block text-xs text-stone-500">{t(`bedForm.hint.${s}` as const)}</span>
          </button>
        ))}
      </div>
      <Field label={t("bedForm.notes")}>
        <textarea
          className="field min-h-20"
          maxLength={500}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t("bedForm.notesPlaceholder")}
        />
      </Field>
      <FormError message={error} />
      <FormActions pending={pending} submitLabel={t("bedForm.submit")} onCancel={onCancel} />
    </form>
  );
}
