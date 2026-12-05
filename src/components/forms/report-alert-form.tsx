"use client";

import { useState, useTransition, type FormEvent } from "react";
import { createRepairAlert } from "@/actions/camp-actions";
import { useT } from "@/i18n/client";
import { ALERT_CATEGORIES, ALERT_PRIORITIES, type AlertCategory, type AlertPriority } from "@/lib/constants";
import type { CampTreeNode } from "@/lib/types";
import { CATEGORY_ICON, PRIORITY_STYLE, cx } from "@/lib/ui-styles";
import { Icon3d } from "../ui";
import { useToast } from "../toaster";
import { useViewer } from "../viewer";
import { CascadingBedPicker, Field, FieldGroup, FormActions, FormError, type BedSelection } from "./fields";

interface ReportAlertFormProps {
  tree: CampTreeNode[];
  initial?: Partial<BedSelection>;
  lockLocation?: boolean;
  onDone: () => void;
  onCancel: () => void;
}

export function ReportAlertForm({ tree, initial, lockLocation, onDone, onCancel }: ReportAlertFormProps) {
  const toast = useToast();
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [location, setLocation] = useState<BedSelection>({
    campId: initial?.campId ?? "",
    roomId: initial?.roomId ?? "",
    bedId: initial?.bedId ?? "",
  });
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<AlertCategory>("plumbing");
  const [priority, setPriority] = useState<AlertPriority>("medium");
  const viewer = useViewer();
  const [reportedBy, setReportedBy] = useState(viewer?.name ?? "");

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!location.campId) return setError(t("report.chooseCamp"));
    startTransition(async () => {
      const result = await createRepairAlert({
        campId: location.campId,
        roomId: location.roomId,
        bedId: location.bedId,
        title,
        description,
        category,
        priority,
        reportedBy,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(t("toast.alertReported"));
      onDone();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <CascadingBedPicker tree={tree} value={location} onChange={setLocation} mode="alert" lockAll={lockLocation} />

      <FieldGroup label={t("field.category")}>
        <div className="grid grid-cols-5 gap-2" role="radiogroup">
          {ALERT_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={category === c}
              onClick={() => setCategory(c)}
              className={cx(
                "flex flex-col items-center gap-1 rounded-2xl border px-1 py-2 text-[11px] font-semibold transition",
                category === c ? "border-brand-500 bg-brand-50 ring-2 ring-brand-500/30" : "border-stone-200 hover:bg-stone-50",
              )}
            >
              <Icon3d name={CATEGORY_ICON[c]} size={30} />
              {t(`category.${c}` as const)}
            </button>
          ))}
        </div>
      </FieldGroup>

      <FieldGroup label={t("field.priority")}>
        <div className="flex flex-wrap gap-2" role="radiogroup">
          {ALERT_PRIORITIES.map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={priority === p}
              onClick={() => setPriority(p)}
              className={cx(
                "rounded-full px-3 py-1 text-xs font-bold ring-1 ring-inset transition",
                PRIORITY_STYLE[p],
                priority === p ? "ring-2 ring-ink outline-2 outline-offset-1 outline-ink/10" : "opacity-60 hover:opacity-100",
              )}
            >
              {t(`priority.${p}` as const)}
            </button>
          ))}
        </div>
      </FieldGroup>

      <Field label={t("field.title")}>
        <input
          className="field"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          minLength={3}
          maxLength={160}
          placeholder={t("report.titlePlaceholder")}
        />
      </Field>
      <Field label={t("field.description")}>
        <textarea
          className="field min-h-24"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={2000}
          placeholder={t("report.descriptionPlaceholder")}
        />
      </Field>
      <Field label={t("field.reportedBy")}>
        <input
          className="field"
          value={reportedBy}
          onChange={(e) => setReportedBy(e.target.value)}
          required
          minLength={2}
          maxLength={120}
          placeholder={t("report.reportedByPlaceholder")}
        />
      </Field>

      <FormError message={error} />
      <FormActions pending={pending} submitLabel={t("report.submit")} onCancel={onCancel} variant="brand" />
    </form>
  );
}
