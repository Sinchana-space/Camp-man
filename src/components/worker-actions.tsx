"use client";

import { useState } from "react";
import { useT } from "@/i18n/client";
import type { CampTreeNode, WorkerListItem } from "@/lib/types";
import { AssignWorkerForm } from "./forms/assign-worker-form";
import { TransferCheckoutForm, type TransferSubject } from "./forms/transfer-checkout-form";
import { Modal } from "./modal";
import { Icon3d } from "./ui";
import { useCan } from "./viewer";

/** Assign / transfer / check-out buttons for one worker (profile page). */
export function WorkerActions({ worker, subject, tree }: { worker: WorkerListItem; subject: TransferSubject; tree: CampTreeNode[] }) {
  const t = useT();
  const [open, setOpen] = useState<"assign" | "transfer" | "checkout" | null>(null);
  const canMoveHere = useCan("workers.move", worker.currentCampId);
  const canMoveAny = useCan("workers.move");
  const close = () => setOpen(null);

  if (worker.currentBedId) {
    if (!canMoveHere) return null;
    return (
      <>
        <button type="button" className="btn-brand" onClick={() => setOpen("transfer")}>
          <Icon3d name="travel" size={22} />
          {t("transfer.transfer")}
        </button>
        <button type="button" className="btn-secondary" onClick={() => setOpen("checkout")}>
          <Icon3d name="lock" size={22} />
          {t("transfer.checkout")}
        </button>
        <Modal open={open === "transfer" || open === "checkout"} onClose={close} title={t("camp.transferTitle")} icon="travel" size="lg">
          <TransferCheckoutForm
            tree={tree}
            worker={subject}
            defaultAction={open === "checkout" ? "checkout" : "transfer"}
            defaultCampId={worker.currentCampId ?? undefined}
            onDone={close}
            onCancel={close}
          />
        </Modal>
      </>
    );
  }
  if (!canMoveAny) return null;
  return (
    <>
      <button type="button" className="btn-brand" onClick={() => setOpen("assign")}>
        <Icon3d name="boy" size={22} />
        {t("camp.assign")}
      </button>
      <Modal open={open === "assign"} onClose={close} title={t("camp.assignWorker", { name: worker.fullName })} icon="boy" size="lg">
        <AssignWorkerForm tree={tree} workers={[worker]} initial={{ workerId: worker.id }} lockWorker onDone={close} onCancel={close} />
      </Modal>
    </>
  );
}
