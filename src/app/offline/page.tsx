import type { Metadata } from "next";
import { Illustration } from "@/components/ui";
import { getT } from "@/i18n/server";

export const metadata: Metadata = { title: "Offline" };

export default async function OfflinePage() {
  const t = await getT();
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <Illustration name="no-data" className="mx-auto h-40 w-auto" />
      <h1 className="mt-6 text-2xl font-extrabold">{t("offline.title")}</h1>
      <p className="mt-2 text-stone-600">{t("offline.body")}</p>
      <a href="/" className="btn-primary mt-6 inline-flex">
        {t("error.retry")}
      </a>
    </div>
  );
}
