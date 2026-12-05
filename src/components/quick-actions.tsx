"use client";

import { useState } from "react";
import { useT } from "@/i18n/client";
import type { CampTreeNode, WorkerListItem } from "@/lib/types";
import { AssignWorkerForm } from "./forms/assign-worker-form";
import { ReportAlertForm } from "./forms/report-alert-form";
import { Modal } from "./modal";
import { Icon3d } from "./ui";
import { useCan } from "./viewer";

interface QuickActionsProps {
  tree: CampTreeNode[];
  workers: WorkerListItem[];
  campId?: string;
  showAssign?: boolean;
  showReport?: boolean;
}

/** "Assign Worker" and "Report Repair Alert" buttons with their modals. */
export function QuickActions({ tree, workers, campId, showAssign = true, showReport = true }: QuickActionsProps) {
  const [open, setOpen] = useState<"assign" | "report" | null>(null);
  const close = () => setOpen(null);
  const t = useT();
  const canMove = useCan("workers.move", campId);
  const canReport = useCan("alerts.create", campId);

  return (
    <>
      {showAssign && canMove ? (
        <button type="button" className="btn-brand" onClick={() => setOpen("assign")}>
          <Icon3d name="boy" size={22} />
          {t("quick.assign")}
        </button>
      ) : null}
      {showReport && canReport ? (
        <button type="button" className="btn-secondary" onClick={() => setOpen("report")}>
          <Icon3d name="megaphone" size={22} />
          {t("quick.report")}
        </button>
      ) : null}

      <Modal open={open === "assign"} onClose={close} title={t("quick.assignTitle")} description={t("quick.assignDescription")} icon="boy" size="lg">
        <AssignWorkerForm tree={tree} workers={workers} initial={{ campId }} onDone={close} onCancel={close} />
      </Modal>
      <Modal open={open === "report"} onClose={close} title={t("quick.reportTitle")} description={t("quick.reportDescription")} icon="megaphone" size="lg">
        <ReportAlertForm tree={tree} initial={{ campId }} onDone={close} onCancel={close} />
      </Modal>
    </>
  );
}
