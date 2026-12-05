import type { Metadata } from "next";
import Link from "next/link";
import { Badge, EmptyState, Icon3d, PeepAvatar } from "@/components/ui";
import { getExpiringDocumentCounts, getWorkers } from "@/db/queries";
import { getT } from "@/i18n/server";
import { WORKER_STATUSES, isOneOf } from "@/lib/constants";
import { can } from "@/lib/permissions";
import { WORKER_STATUS_STYLE, cx } from "@/lib/ui-styles";
import { requireUser } from "@/server/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Workers" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function WorkersPage({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireUser("/workers");
  const t = await getT();
  const params = await searchParams;
  const q = (typeof params.q === "string" ? params.q : "").trim().toLowerCase();
  const status = isOneOf(WORKER_STATUSES, params.status) ? params.status : undefined;
  const placement = params.placement === "bedded" || params.placement === "unassigned" ? params.placement : undefined;

  const [all, expiring] = await Promise.all([getWorkers(), getExpiringDocumentCounts(30)]);
  const workers = all.filter(
    (w) =>
      (!status || w.status === status) &&
      (!placement || (placement === "bedded" ? Boolean(w.currentBedId) : !w.currentBedId)) &&
      (!q || [w.fullName, w.employeeCode, w.department, w.role, w.currentCampName ?? "", w.currentBedCode ?? ""].some((v) => v.toLowerCase().includes(q))),
  );

  return (
    <div className="space-y-6">
      <section className="card flex flex-wrap items-center gap-4 p-6">
        <Icon3d name="girl" size={56} />
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-extrabold tracking-tight">{t("workers.title")}</h1>
          <p className="text-stone-600">{t("workers.subtitle", { n: all.length, bedded: all.filter((w) => w.currentBedId).length })}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can(viewer, "workers.import") ? (
            <Link href="/workers/import" className="btn-brand">
              {t("workers.import")}
            </Link>
          ) : null}
          {can(viewer, "reports.export") ? (
            <>
              <a href="/api/export/workers" className="btn-secondary">
                {t("workers.exportCsv")}
              </a>
              <a href="/api/export/occupancy?format=xlsx" className="btn-secondary">
                {t("export.excel")}
              </a>
              <a href="/api/export/occupancy?format=pdf" className="btn-secondary">
                {t("export.pdf")}
              </a>
            </>
          ) : null}
        </div>
      </section>

      <form className="card grid gap-3 p-4 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end" role="search">
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-500">{t("common.search")}</span>
          <input name="q" defaultValue={q} className="field" placeholder={t("camp.searchWorkers")} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-500">{t("field.status")}</span>
          <select name="status" defaultValue={status ?? ""} className="field">
            <option value="">{t("alerts.anyStatus")}</option>
            {WORKER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`workerStatus.${s}` as const)}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-500">{t("workers.placement")}</span>
          <select name="placement" defaultValue={placement ?? ""} className="field">
            <option value="">{t("common.all")}</option>
            <option value="bedded">{t("workers.bedded")}</option>
            <option value="unassigned">{t("camp.scopeNoBed")}</option>
          </select>
        </label>
        <button type="submit" className="btn-primary">
          {t("common.apply")}
        </button>
      </form>

      {workers.length === 0 ? (
        <div className="card">
          <EmptyState illustration="people-search" title={t("camp.noWorkersMatch")} description={t("camp.tryOtherSearch")} />
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {workers.map((w) => (
            <li key={w.id}>
              <Link href={`/workers/${w.id}`} className="card flex items-center gap-3 p-4 transition hover:-translate-y-0.5 hover:shadow-md">
                <PeepAvatar seed={w.employeeCode} size={48} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{w.fullName}</p>
                  <p className="truncate text-xs text-stone-500">
                    {w.employeeCode} · {w.department} · {w.role}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    <Badge className={WORKER_STATUS_STYLE[w.status]}>{t(`workerStatus.${w.status}` as const)}</Badge>
                    {w.currentBedCode ? (
                      <Badge className="bg-sky-50 text-sky-700 ring-sky-600/20">
                        {w.currentCampName} · {w.currentBedCode}
                      </Badge>
                    ) : (
                      <Badge className="bg-stone-50 text-stone-600 ring-stone-500/20">{t("camp.scopeNoBed")}</Badge>
                    )}
                    {expiring.get(w.id) ? (
                      <Badge className={cx("bg-amber-50 text-amber-800 ring-amber-600/20")}>{t("workers.docsExpiring")}</Badge>
                    ) : null}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
