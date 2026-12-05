"use client";

import { useTransition } from "react";
import { updateRepairAlertStatus } from "@/actions/camp-actions";
import type { AlertStatus } from "@/lib/constants";
import { cx } from "@/lib/ui-styles";
import { useT } from "@/i18n/client";
import { useToast } from "./toaster";
import { useCan } from "./viewer";
import { Spinner } from "./ui";

/** Inline Start Progress / Resolve / Reopen buttons for an alert. */
export function AlertStatusActions({ alertId, campId, status, compact = false }: { alertId: string; campId: string; status: AlertStatus; compact?: boolean }) {
  const toast = useToast();
  const t = useT();
  const allowed = useCan("alerts.update", campId);
  const [pending, startTransition] = useTransition();

  function move(next: AlertStatus, message: string) {
    startTransition(async () => {
      const result = await updateRepairAlertStatus({ alertId, status: next });
      if (result.ok) toast.success(message);
      else toast.error(result.error);
    });
  }

  const size = compact ? "px-2.5 py-1 text-xs" : "";
  if (!allowed) return null;
  return (
    <div className="flex items-center gap-1.5" aria-busy={pending}>
      {pending ? <Spinner className="text-stone-400" /> : null}
      {status === "open" ? (
        <button type="button" className={cx("btn-secondary", size)} disabled={pending} onClick={() => move("in_progress", t("toast.inProgress"))}>
          {t("alert.startProgress")}
        </button>
      ) : null}
      {status !== "resolved" ? (
        <button type="button" className={cx("btn-primary", size)} disabled={pending} onClick={() => move("resolved", t("toast.resolved"))}>
          {t("alert.resolve")}
        </button>
      ) : (
        <button type="button" className={cx("btn-ghost", size)} disabled={pending} onClick={() => move("open", t("toast.reopened"))}>
          {t("alert.reopen")}
        </button>
      )}
    </div>
  );
}
