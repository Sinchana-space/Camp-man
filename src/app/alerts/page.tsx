import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { alertLocation } from "@/components/alert-card";
import { AlertStatusActions } from "@/components/alert-status-actions";
import { AlertsFilters } from "@/components/alerts-filters";
import { QuickActions } from "@/components/quick-actions";
import { Badge, EmptyState, Icon3d, Illustration } from "@/components/ui";
import { getAlerts, getCampOptions, getCampTree } from "@/db/queries";
import { getLocale, getT } from "@/i18n/server";
import { ALERT_CATEGORIES, ALERT_PRIORITIES, ALERT_STATUSES, isOneOf } from "@/lib/constants";
import { requireUser } from "@/server/auth";
import { formatCampLocalTime } from "@/lib/time";
import type { AlertFilters } from "@/lib/types";
import { ALERT_STATUS_STYLE, CATEGORY_ICON, PRIORITY_EDGE, PRIORITY_STYLE, cx } from "@/lib/ui-styles";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Repair Alerts" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(value: string | string[] | undefined): string | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  return v && v.trim() ? v.trim() : undefined;
}

function parseFilters(raw: Record<string, string | string[] | undefined>): AlertFilters {
  const camp = one(raw.camp);
  const status = one(raw.status);
  const priority = one(raw.priority);
  const category = one(raw.category);
  return {
    campId: camp && /^[0-9a-f-]{36}$/i.test(camp) ? camp : undefined,
    status: status === "unresolved" ? "unresolved" : isOneOf(ALERT_STATUSES, status) ? status : undefined,
    priority: isOneOf(ALERT_PRIORITIES, priority) ? priority : undefined,
    category: isOneOf(ALERT_CATEGORIES, category) ? category : undefined,
    q: one(raw.q)?.slice(0, 100),
  };
}

export default async function AlertsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireUser("/alerts");
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const filters = parseFilters(await searchParams);
  const [alerts, camps, tree] = await Promise.all([getAlerts(filters), getCampOptions(), getCampTree()]);

  const tally = {
    open: alerts.filter((a) => a.status === "open").length,
    in_progress: alerts.filter((a) => a.status === "in_progress").length,
    resolved: alerts.filter((a) => a.status === "resolved").length,
    critical: alerts.filter((a) => a.priority === "critical" && a.status !== "resolved").length,
  };

  return (
    <div className="space-y-6">
      <section className="card flex flex-col gap-6 overflow-hidden p-6 md:flex-row md:items-center">
        <div className="flex-1">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-700">{t("alerts.eyebrow")}</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight">{t("alerts.title")}</h1>
          <p className="mt-1 text-stone-600">{t("alerts.subtitle")}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {[
              { label: t("alertStatus.open"), value: tally.open, cls: ALERT_STATUS_STYLE.open },
              { label: t("alertStatus.in_progress"), value: tally.in_progress, cls: ALERT_STATUS_STYLE.in_progress },
              { label: t("alertStatus.resolved"), value: tally.resolved, cls: ALERT_STATUS_STYLE.resolved },
              { label: t("alerts.criticalUnresolved"), value: tally.critical, cls: PRIORITY_STYLE.critical },
            ].map((t) => (
              <span key={t.label} className={cx("rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset", t.cls)}>
                {t.label} <strong className="tabular">{t.value}</strong>
              </span>
            ))}
          </div>
          <div className="mt-5">
            <QuickActions tree={tree} workers={[]} campId={filters.campId} showAssign={false} />
          </div>
        </div>
        <Illustration name="maintenance" priority className="mx-auto w-56 md:w-64" />
      </section>

      <Suspense fallback={<div className="card h-[88px] animate-pulse" />}>
        <AlertsFilters camps={camps} />
      </Suspense>

      {alerts.length === 0 ? (
        <div className="card">
          <EmptyState illustration="no-data" title={t("alerts.noMatch")} description={t("alerts.noMatchHint")} />
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="card hidden overflow-hidden lg:block">
            <table className="w-full text-start text-sm">
              <thead className="bg-stone-50 text-xs uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">{t("alerts.colAlert")}</th>
                  <th className="px-4 py-3 font-semibold">{t("alerts.colLocation")}</th>
                  <th className="px-4 py-3 font-semibold">{t("field.priority")}</th>
                  <th className="px-4 py-3 font-semibold">{t("field.status")}</th>
                  <th className="px-4 py-3 font-semibold">{t("alerts.colReported")}</th>
                  <th className="px-4 py-3 text-end font-semibold">{t("alerts.colActions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {alerts.map((a) => (
                  <tr key={a.id} className={cx("border-s-4 align-top", PRIORITY_EDGE[a.priority], a.status === "resolved" && "opacity-60")}>
                    <td className="max-w-sm px-4 py-3">
                      <div className="flex items-start gap-3">
                        <Icon3d name={a.priority === "critical" ? "fire" : CATEGORY_ICON[a.category]} size={34} />
                        <div className="min-w-0">
                          <p className="font-semibold text-ink">{a.title}</p>
                          <p className="line-clamp-1 text-xs text-stone-500">
                            {t(`category.${a.category}` as const)} · {t("alert.by", { name: a.reportedBy })}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/camps/${a.campId}`} className="font-semibold hover:text-brand-700">
                        {a.campCode}
                      </Link>
                      <p className="text-xs text-stone-500">{alertLocation(a, t)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge className={PRIORITY_STYLE[a.priority]}>{t(`priority.${a.priority}` as const)}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge className={ALERT_STATUS_STYLE[a.status]}>{t(`alertStatus.${a.status}` as const)}</Badge>
                      {a.resolvedAt ? (
                        <p className="mt-1 text-[11px] text-stone-500">{formatCampLocalTime(a.resolvedAt, a.campTimezone, { locale })}</p>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-stone-600">
                      {formatCampLocalTime(a.createdAt, a.campTimezone, { locale })}
                      <span className="block font-sans text-[10px] text-stone-400">{a.campTimezone}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end">
                        <AlertStatusActions alertId={a.id} campId={a.campId} status={a.status} compact />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="space-y-3 lg:hidden">
            {alerts.map((a) => (
              <article key={a.id} className={cx("card border-s-4 p-4", PRIORITY_EDGE[a.priority], a.status === "resolved" && "opacity-70")}>
                <div className="flex items-start gap-3">
                  <Icon3d name={a.priority === "critical" ? "fire" : CATEGORY_ICON[a.category]} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge className={PRIORITY_STYLE[a.priority]}>{t(`priority.${a.priority}` as const)}</Badge>
                      <Badge className={ALERT_STATUS_STYLE[a.status]}>{t(`alertStatus.${a.status}` as const)}</Badge>
                    </div>
                    <p className="mt-1 font-semibold">{a.title}</p>
                    <p className="text-xs text-stone-500">
                      {a.campCode} · {alertLocation(a, t)} · {formatCampLocalTime(a.createdAt, a.campTimezone, { locale })}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex justify-end">
                  <AlertStatusActions alertId={a.id} campId={a.campId} status={a.status} compact />
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
