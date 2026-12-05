"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useOptionalI18n } from "@/i18n/client";
import { Illustration } from "./ui";

export function ErrorView({ error, reset, title }: { error: Error & { digest?: string }; reset: () => void; title?: string }) {
  const { t } = useOptionalI18n();
  useEffect(() => {
    console.error(error);
  }, [error]);

  const dbMissing = error.message.includes("DATABASE_URL");
  return (
    <div className="card mx-auto flex max-w-xl flex-col items-center px-6 py-10 text-center">
      <Illustration name="server-down" className="mb-6 w-56" />
      <h1 className="text-xl font-bold text-ink">{title ?? t("error.title")}</h1>
      <p className="mt-2 text-sm text-stone-600">
        {dbMissing ? t("error.dbMissing") : t("error.generic")}
      </p>
      {error.digest ? <p className="mt-2 font-mono text-xs text-stone-400">{t("error.ref", { ref: error.digest })}</p> : null}
      <div className="mt-6 flex gap-2">
        <button type="button" className="btn-primary" onClick={reset}>
          {t("error.retry")}
        </button>
        <Link href="/" className="btn-secondary">
          {t("common.backToOverview")}
        </Link>
      </div>
    </div>
  );
}
