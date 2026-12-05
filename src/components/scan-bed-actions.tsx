"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "@/i18n/client";
import type { CampTreeNode, WorkerListItem, WorkspaceBed } from "@/lib/types";
import { cx } from "@/lib/ui-styles";
import { AssignWorkerForm } from "./forms/assign-worker-form";
import { ReportAlertForm } from "./forms/report-alert-form";
import { TransferCheckoutForm } from "./forms/transfer-checkout-form";
import { useCan } from "./viewer";

/** Phone-friendly actions after scanning a bed QR code. */
export function ScanBedActions({
  bed,
  campId,
  campName,
  campTimezone,
  roomId,
  tree,
  workers,
}: {
  bed: WorkspaceBed;
  campId: string;
  campName: string;
  campTimezone: string;
  roomId: string;
  tree: CampTreeNode[];
  workers: WorkerListItem[];
}) {
  const t = useT();
  const router = useRouter();
  const canMove = useCan("workers.move", campId);
  const canReport = useCan("alerts.create", campId);
  const placement = bed.status === "available" ? "assign" : bed.status === "occupied" && bed.occupant ? "transfer" : null;
  const tabs = [
    ...(placement && canMove ? [{ key: placement, label: placement === "assign" ? t("scan.checkIn") : t("scan.checkOut") }] : []),
    ...(canReport ? [{ key: "report" as const, label: t("scan.report") }] : []),
  ];
  const [tab, setTab] = useState<string>(tabs[0]?.key ?? "");
  const [done, setDone] = useState(false);
  const finish = () => {
    setDone(true);
    router.refresh();
  };

  if (tabs.length === 0) return <p className="text-sm text-stone-500">{t("scan.nothingToDo")}</p>;
  if (done) {
    return (
      <div className="space-y-3 text-center">
        <p className="text-base font-semibold text-emerald-700">{t("scan.done")}</p>
        <button type="button" className="btn-secondary" onClick={() => setDone(false)}>
          {t("scan.again")}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-1 rounded-xl bg-stone-100 p-1" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }} role="tablist">
        {tabs.map((tb) => (
          <button
            key={tb.key}
            type="button"
            role="tab"
            aria-selected={tab === tb.key}
            onClick={() => setTab(tb.key)}
            className={cx("rounded-lg py-2.5 text-sm font-semibold", tab === tb.key ? "bg-white text-ink shadow-sm" : "text-stone-500")}
          >
            {tb.label}
          </button>
        ))}
      </div>
      {tab === "assign" ? (
        <AssignWorkerForm tree={tree} workers={workers} initial={{ campId, roomId, bedId: bed.id }} lockBed onDone={finish} onCancel={() => router.back()} />
      ) : null}
      {tab === "transfer" && bed.occupant ? (
        <TransferCheckoutForm
          tree={tree}
          defaultAction="checkout"
          defaultCampId={campId}
          worker={{
            id: bed.occupant.id,
            fullName: bed.occupant.fullName,
            employeeCode: bed.occupant.employeeCode,
            department: bed.occupant.department,
            role: bed.occupant.role,
            campName,
            campTimezone,
            bedCode: bed.bedCode,
            checkInAt: bed.occupant.checkInAt,
          }}
          onDone={finish}
          onCancel={() => router.back()}
        />
      ) : null}
      {tab === "report" ? (
        <ReportAlertForm tree={tree} initial={{ campId, roomId, bedId: bed.id }} lockLocation onDone={finish} onCancel={() => router.back()} />
      ) : null}
    </div>
  );
}
