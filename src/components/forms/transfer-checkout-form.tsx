"use client";

import { useState, useTransition, type FormEvent } from "react";
import { transferOrCheckoutWorker } from "@/actions/camp-actions";
import { useI18n } from "@/i18n/client";
import { formatCampLocalTime } from "@/lib/time";
import type { CampTreeNode } from "@/lib/types";
import { cx } from "@/lib/ui-styles";
import { Icon3d, PeepAvatar } from "../ui";
import { useToast } from "../toaster";
import { CascadingBedPicker, FormActions, FormError, type BedSelection } from "./fields";

export interface TransferSubject {
  id: string;
  fullName: string;
  employeeCode: string;
  department: string;
  role: string;
  campName: string | null;
  campTimezone: string | null;
  bedCode: string | null;
  checkInAt: string | null;
}

interface TransferCheckoutFormProps {
  tree: CampTreeNode[];
  worker: TransferSubject;
  defaultAction?: "transfer" | "checkout";
  defaultCampId?: string;
  onDone: () => void;
  onCancel: () => void;
}

export function TransferCheckoutForm({ tree, worker, defaultAction = "transfer", defaultCampId, onDone, onCancel }: TransferCheckoutFormProps) {
  const toast = useToast();
  const { locale, t } = useI18n();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<"transfer" | "checkout">(defaultAction);
  const [target, setTarget] = useState<BedSelection>({ campId: defaultCampId ?? "", roomId: "", bedId: "" });

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (action === "transfer" && (!target.campId || !target.roomId || !target.bedId)) {
      setError(t("transfer.chooseTarget"));
      return;
    }
    startTransition(async () => {
      const result = await transferOrCheckoutWorker({
        workerId: worker.id,
        action,
        targetCampId: action === "transfer" ? target.campId : null,
        targetRoomId: action === "transfer" ? target.roomId : null,
        targetBedId: action === "transfer" ? target.bedId : null,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(action === "transfer" ? t("toast.transferred", { name: worker.fullName }) : t("toast.checkedOut", { name: worker.fullName }));
      onDone();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="flex items-center gap-3 rounded-2xl bg-stone-50 p-3 ring-1 ring-stone-200">
        <PeepAvatar seed={worker.employeeCode} size={48} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{worker.fullName}</p>
          <p className="text-xs text-stone-500">
            {worker.employeeCode} · {worker.department} · {worker.role}
          </p>
          <p className="mt-1 text-xs text-stone-600">
            {worker.campName ?? t("transfer.noCamp")}
            {worker.bedCode ? ` · ${t("common.bed")} ${worker.bedCode}` : ""}
            {worker.checkInAt ? ` · ${t("transfer.inSince", { time: formatCampLocalTime(worker.checkInAt, worker.campTimezone, { locale }) })}` : ""}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("transfer.action")}>
        {(
          [
            { key: "transfer", label: t("transfer.transfer"), hint: t("transfer.transferHint"), icon: "travel" },
            { key: "checkout", label: t("transfer.checkout"), hint: t("transfer.checkoutHint"), icon: "lock" },
          ] as const
        ).map((opt) => (
          <button
            key={opt.key}
            type="button"
            role="radio"
            aria-checked={action === opt.key}
            onClick={() => setAction(opt.key)}
            className={cx(
              "flex items-center gap-3 rounded-2xl border p-3 text-start transition",
              action === opt.key ? "border-brand-500 bg-brand-50 ring-2 ring-brand-500/30" : "border-stone-200 hover:bg-stone-50",
            )}
          >
            <Icon3d name={opt.icon} size={34} />
            <span>
              <span className="block text-sm font-semibold">{opt.label}</span>
              <span className="block text-xs text-stone-500">{opt.hint}</span>
            </span>
          </button>
        ))}
      </div>

      {action === "transfer" ? (
        <CascadingBedPicker tree={tree} value={target} onChange={setTarget} mode="assign" />
      ) : (
        <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-600/20">
          {worker.bedCode ? `${t("transfer.bedFreed", { bed: worker.bedCode })} ` : ""}
          {t("transfer.checkoutExplain", { name: worker.fullName })}
        </p>
      )}

      <FormError message={error} />
      <FormActions
        pending={pending}
        submitLabel={action === "transfer" ? t("transfer.submitTransfer") : t("transfer.submitCheckout")}
        onCancel={onCancel}
        variant={action === "transfer" ? "brand" : "danger"}
      />
    </form>
  );
}
