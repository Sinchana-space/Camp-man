"use client";

import { ErrorView } from "@/components/error-view";
import { useT } from "@/i18n/client";

export default function AlertsError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT();
  return <ErrorView error={error} reset={reset} title={t("error.alerts")} />;
}
