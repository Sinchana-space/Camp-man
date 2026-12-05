"use client";

import { useTransition } from "react";
import { runOverdueCheckNow } from "@/actions/admin-actions";
import { useT } from "@/i18n/client";
import { useToast } from "./toaster";
import { Spinner } from "./ui";

export function RunOverdueButton() {
  const t = useT();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      className="btn-brand"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const r = await runOverdueCheckNow();
          if (r.ok && r.data) toast.success(t("notifications.ran", { overdue: r.data.overdue, sent: r.data.sent }));
          else if (!r.ok) toast.error(r.error);
        })
      }
    >
      {pending ? <Spinner /> : null}
      {t("notifications.runNow")}
    </button>
  );
}
