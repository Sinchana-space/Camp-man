import Link from "next/link";
import { Illustration } from "@/components/ui";
import { getT } from "@/i18n/server";

export default async function NotFound() {
  const t = await getT();
  return (
    <div className="card mx-auto flex max-w-xl flex-col items-center px-6 py-10 text-center">
      <Illustration name="page-not-found" className="mb-6 w-64" />
      <h1 className="text-xl font-bold text-ink">{t("notFound.title")}</h1>
      <p className="mt-2 text-sm text-stone-600">{t("notFound.body")}</p>
      <Link href="/" className="btn-primary mt-6">
        {t("common.backToOverview")}
      </Link>
    </div>
  );
}
