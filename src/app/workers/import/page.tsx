import type { Metadata } from "next";
import Link from "next/link";
import { ImportForm } from "@/components/import-form";
import { Illustration } from "@/components/ui";
import { getT } from "@/i18n/server";
import { can } from "@/lib/permissions";
import { requireUser } from "@/server/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Import workers" };

const SAMPLE = `employee_code,full_name,phone,department,role,status
EMP-2001,Ramesh Iyer,+91 98 1234 5678,Civil Works,Mason,active
EMP-2002,Yusuf Rahman,+971 50 555 0101,MEP,Electrician,active`;

export default async function ImportPage() {
  const viewer = await requireUser("/workers/import");
  const t = await getT();
  if (!can(viewer, "workers.import")) {
    return <p className="card p-6 text-sm text-stone-600">{t("common.noPermission")}</p>;
  }
  return (
    <div className="space-y-6">
      <Link href="/workers" className="btn-ghost px-2 py-1 text-sm">
        {t("workers.back")}
      </Link>
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="card p-6">
          <h1 className="text-2xl font-extrabold tracking-tight">{t("import.title")}</h1>
          <p className="mb-5 mt-1 text-sm text-stone-600">{t("import.subtitle")}</p>
          <ImportForm />
        </section>
        <aside className="card space-y-4 p-6">
          <Illustration name="well-done" className="mx-auto w-48" />
          <h2 className="font-bold">{t("import.formatTitle")}</h2>
          <p className="text-sm text-stone-600">{t("import.formatBody")}</p>
          <pre className="overflow-x-auto rounded-xl bg-stone-100 p-3 text-[11px] leading-relaxed" dir="ltr">
            {SAMPLE}
          </pre>
          <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE + "\n")}`} download="camp-man-workers-template.csv" className="btn-secondary">
            {t("import.template")}
          </a>
        </aside>
      </div>
    </div>
  );
}
