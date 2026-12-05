import Link from "next/link";
import { AlertCard } from "@/components/alert-card";
import { LiveClock } from "@/components/live-clock";
import { QuickActions } from "@/components/quick-actions";
import { EmptyState, Icon3d, Illustration, OccupancyBar, PeepAvatar, SectionHeader } from "@/components/ui";
import { getAlerts, getCampSummaries, getCampTree, getWorkers } from "@/db/queries";
import type { MessageKey } from "@/i18n/dictionaries/en";
import { getLocale, getT } from "@/i18n/server";
import type { CampSummary } from "@/lib/types";
import { requireUser } from "@/server/auth";
import { cx, type Icon3dName } from "@/lib/ui-styles";

export const dynamic = "force-dynamic";

interface Kpi {
  label: MessageKey;
  value: number;
  icon: Icon3dName;
  sub?: string;
  tone?: "danger";
}

function totals(camps: CampSummary[]) {
  return camps.reduce(
    (acc, c) => ({
      beds: acc.beds + c.totalBeds,
      available: acc.available + c.beds.available,
      occupied: acc.occupied + c.beds.occupied,
      maintenance: acc.maintenance + c.beds.maintenance,
      reserved: acc.reserved + c.beds.reserved,
      workers: acc.workers + c.activeWorkers,
      open: acc.open + c.openAlerts,
      critical: acc.critical + c.criticalAlerts,
    }),
    { beds: 0, available: 0, occupied: 0, maintenance: 0, reserved: 0, workers: 0, open: 0, critical: 0 },
  );
}

export default async function OverviewPage() {
  await requireUser("/");
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const [camps, alerts, tree, workers] = await Promise.all([
    getCampSummaries(),
    getAlerts({ status: "unresolved" }, 12),
    getCampTree(),
    getWorkers(),
  ]);
  const tot = totals(camps);
  const occupancyPct = tot.beds ? Math.round((tot.occupied / tot.beds) * 100) : 0;
  const residents = workers.filter((w) => w.currentBedId).slice(0, 7);
  const waiting = workers.filter((w) => !w.currentBedId && (w.status === "active" || w.status === "on_leave")).length;

  const kpis: Kpi[] = [
    { label: "kpi.totalBeds", value: tot.beds, icon: "key", sub: t("kpi.camps", { n: camps.length }) },
    { label: "kpi.available", value: tot.available, icon: "tick", sub: t("kpi.reserved", { n: tot.reserved }) },
    { label: "kpi.occupied", value: tot.occupied, icon: "boy", sub: t("kpi.occupancy", { pct: occupancyPct }) },
    { label: "kpi.maintenance", value: tot.maintenance, icon: "tool", sub: t("kpi.outOfService") },
    { label: "kpi.activeWorkers", value: tot.workers, icon: "girl", sub: t("kpi.awaitingBed", { n: waiting }) },
    { label: "kpi.openCritical", value: tot.open, icon: "fire", sub: t("kpi.critical", { n: tot.critical }), tone: tot.critical > 0 ? "danger" : undefined },
  ];

  return (
    <div className="space-y-10">
      {/* Hero */}
      <section className="card relative overflow-hidden p-6 sm:p-8">
        <div className="absolute -right-24 -top-24 size-72 rounded-full bg-brand-100/60 blur-3xl" aria-hidden="true" />
        <div className="relative grid items-center gap-6 lg:grid-cols-[1fr_340px]">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-700">{t("overview.eyebrow")}</p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">{t("overview.title")}</h1>
            <p className="mt-2 max-w-xl text-stone-600">
              {t("overview.summary", { workers: tot.occupied, camps: camps.length, zones: new Set(camps.map((c) => c.timezone)).size })}{" "}
              {tot.critical > 0 ? (
                <span className="font-semibold text-rose-700">{t("overview.criticalNeedAttention", { n: tot.critical })}</span>
              ) : (
                t("overview.noCritical")
              )}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <QuickActions tree={tree} workers={workers} />
            </div>
            {residents.length > 0 ? (
              <div className="mt-6 flex items-center gap-3">
                <div className="flex -space-x-2.5">
                  {residents.map((w) => (
                    <PeepAvatar key={w.id} seed={w.employeeCode} size={36} className="ring-2 ring-white" />
                  ))}
                </div>
                <p className="text-xs text-stone-500">{t("overview.residents")}</p>
              </div>
            ) : null}
          </div>
          <Illustration name="construction-workers" priority className="mx-auto hidden w-full max-w-[340px] lg:block" />
        </div>
      </section>

      {/* KPIs */}
      <section aria-label={t("overview.keyFigures")} className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {kpis.map((k) => (
          <div key={k.label} className={cx("card flex flex-col gap-3 p-4", k.tone === "danger" && "border-rose-200 bg-rose-50/60")}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">{t(k.label)}</span>
              <Icon3d name={k.icon} size={34} />
            </div>
            <div>
              <div className={cx("text-3xl font-extrabold tracking-tight tabular", k.tone === "danger" ? "text-rose-700" : "text-ink")}>{k.value}</div>
              {k.sub ? <div className="text-xs text-stone-500">{k.sub}</div> : null}
            </div>
          </div>
        ))}
      </section>

      {/* Camps with live clocks */}
      <section>
        <SectionHeader title={t("overview.campsTitle")} description={t("overview.campsDescription")} icon="clock" />
        {camps.length === 0 ? (
          <div className="card">
            <EmptyState illustration="houses" title={t("overview.noCamps")} description={t("overview.noCampsHint")} />
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {camps.map((camp) => {
              const pct = camp.totalBeds ? Math.round((camp.beds.occupied / camp.totalBeds) * 100) : 0;
              return (
                <Link
                  key={camp.id}
                  href={`/camps/${camp.id}`}
                  className="card group flex flex-col gap-4 p-5 transition hover:-translate-y-0.5 hover:shadow-lg"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold tracking-wider text-brand-700">{camp.code}</p>
                      <h3 className="truncate text-lg font-bold text-ink group-hover:text-brand-700">{camp.name}</h3>
                      <p className="flex items-center gap-1 truncate text-xs text-stone-500">
                        <Icon3d name="map-pin" size={16} /> {camp.location}
                      </p>
                    </div>
                    {camp.status === "inactive" ? (
                      <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-600">{t("campStatus.inactive")}</span>
                    ) : null}
                  </div>
                  <LiveClock timezone={camp.timezone} />
                  <div>
                    <div className="mb-1.5 flex justify-between text-xs">
                      <span className="font-semibold text-stone-700">
                        {t("overview.bedsOccupied", { n: camp.beds.occupied, total: camp.totalBeds })}
                      </span>
                      <span className="tabular text-stone-500">{pct}%</span>
                    </div>
                    <OccupancyBar counts={camp.beds} total={camp.totalBeds} label={t("overview.bedsOccupied", { n: camp.beds.occupied, total: camp.totalBeds })} />
                  </div>
                  <dl className="grid grid-cols-4 gap-2 text-center">
                    {[
                      { label: t("overview.free"), value: camp.beds.available, cls: "text-emerald-700" },
                      { label: t("overview.maint"), value: camp.beds.maintenance, cls: "text-amber-700" },
                      { label: t("nav.workers"), value: camp.activeWorkers, cls: "text-ink" },
                      { label: t("overview.alerts"), value: camp.openAlerts, cls: camp.criticalAlerts ? "text-rose-700" : "text-ink" },
                    ].map((s) => (
                      <div key={s.label} className="rounded-xl bg-stone-50 py-2">
                        <dt className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">{s.label}</dt>
                        <dd className={cx("text-lg font-bold tabular", s.cls)}>{s.value}</dd>
                      </div>
                    ))}
                  </dl>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Alerts feed */}
      <section>
        <SectionHeader
          title={t("overview.alertsTitle")}
          description={t("overview.alertsDescription")}
          icon="bell"
          actions={
            <Link href="/alerts" className="btn-secondary">
              {t("overview.openAlertsCenter")}
            </Link>
          }
        />
        {alerts.length === 0 ? (
          <div className="card">
            <EmptyState illustration="completed" title={t("overview.allClear")} description={t("overview.allClearHint")} />
          </div>
        ) : (
          <div className="space-y-3">
            {alerts.map((alert) => (
              <AlertCard key={alert.id} alert={alert} t={t} locale={locale} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
