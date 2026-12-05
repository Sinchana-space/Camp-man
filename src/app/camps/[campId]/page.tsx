import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CampWorkspace } from "@/components/camp-workspace";
import { LiveClock } from "@/components/live-clock";
import { QuickActions } from "@/components/quick-actions";
import { Badge, Icon3d, OccupancyBar } from "@/components/ui";
import { getAlerts, getCampById, getCampRooms, getCampTree, getRecentAuditLogs, getWorkers } from "@/db/queries";
import { getLocale, getT } from "@/i18n/server";
import { BED_STATUSES } from "@/lib/constants";
import { can } from "@/lib/permissions";
import { requireUser } from "@/server/auth";
import { formatCampLocalTime } from "@/lib/time";
import { BED_STATUS_STYLE, cx } from "@/lib/ui-styles";

export const dynamic = "force-dynamic";

type Params = Promise<{ campId: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { campId } = await params;
  try {
    const camp = await getCampById(campId);
    return { title: camp ? `${camp.code} · ${camp.name}` : "Camp not found" };
  } catch {
    return { title: "Camp" };
  }
}

export default async function CampPage({ params }: { params: Params }) {
  const { campId } = await params;
  const viewer = await requireUser(`/camps/${campId}`);
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const camp = await getCampById(campId);
  if (!camp) notFound();

  const [rooms, workers, tree, logs, alerts] = await Promise.all([
    getCampRooms(camp.id),
    getWorkers({ campId: camp.id }),
    getCampTree(),
    getRecentAuditLogs(camp.id, 8),
    getAlerts({ campId: camp.id, status: "unresolved" }, 100),
  ]);

  const counts = { available: 0, occupied: 0, maintenance: 0, reserved: 0 };
  for (const room of rooms) for (const bed of room.beds) counts[bed.status] += 1;
  const total = counts.available + counts.occupied + counts.maintenance + counts.reserved;
  const pct = total ? Math.round((counts.occupied / total) * 100) : 0;
  const critical = alerts.filter((a) => a.priority === "critical").length;

  return (
    <div className="space-y-8">
      {/* Camp header */}
      <section className="card overflow-hidden">
        <div className="grid gap-6 p-6 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-brand-50 text-brand-700 ring-brand-600/20">{camp.code}</Badge>
              <Badge
                className={
                  camp.status === "active" ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20" : "bg-stone-100 text-stone-600 ring-stone-500/20"
                }
              >
                {t(`campStatus.${camp.status}` as const)}
              </Badge>
              {critical > 0 ? <Badge className="bg-rose-600 text-snow ring-rose-700/30">{t("camp.criticalAlerts", { n: critical })}</Badge> : null}
            </div>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-ink">{camp.name}</h1>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-stone-500">
              <Icon3d name="map-pin" size={18} />
              {camp.location} · {t("camp.capacity", { beds: camp.capacityBeds, rooms: rooms.length })}
            </p>
          </div>
          <LiveClock timezone={camp.timezone} variant="hero" />
        </div>
        <div className="border-t border-stone-100 bg-stone-50/60 px-6 py-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-semibold">
              {t("camp.occupancy", { pct })} <span className="font-normal text-stone-500">· {t("camp.bedsOf", { n: counts.occupied, total })}</span>
            </span>
            <div className="flex flex-wrap gap-3 text-xs">
              {BED_STATUSES.map((s) => (
                <span key={s} className="inline-flex items-center gap-1.5 text-stone-600">
                  <span className={cx("size-2.5 rounded-full", BED_STATUS_STYLE[s].dot)} />
                  {t(`bedStatus.${s}` as const)} <strong className="tabular text-ink">{counts[s]}</strong>
                </span>
              ))}
            </div>
          </div>
          <OccupancyBar counts={counts} total={total} className="h-3" label={t("camp.bedsOf", { n: counts.occupied, total })} />
          <div className="mt-4 flex flex-wrap gap-2">
            <QuickActions tree={tree} workers={workers} campId={camp.id} />
            <Link href={`/camps/${camp.id}/qr`} className="btn-secondary">
              <Icon3d name="setting" size={22} />
              {t("qr.printCodes")}
            </Link>
            {can(viewer, "reports.export") ? (
              <>
                <a href={`/api/export/occupancy?format=xlsx&camp=${camp.id}`} className="btn-secondary">
                  <Icon3d name="chart" size={22} />
                  {t("export.excel")}
                </a>
                <a href={`/api/export/occupancy?format=pdf&camp=${camp.id}`} className="btn-secondary">
                  <Icon3d name="calender" size={22} />
                  {t("export.pdf")}
                </a>
              </>
            ) : null}
          </div>
        </div>
      </section>

      <CampWorkspace camp={{ id: camp.id, name: camp.name, timezone: camp.timezone }} rooms={rooms} workers={workers} tree={tree} />

      {/* Activity log */}
      <section className="card p-5">
        <h2 className="mb-3 flex items-center gap-2 text-base font-bold">
          <Icon3d name="calender" size={28} /> {t("camp.recentActivity")}
        </h2>
        {logs.length === 0 ? (
          <p className="text-sm text-stone-500">{t("camp.noActivity")}</p>
        ) : (
          <ol className="space-y-2.5">
            {logs.map((log) => (
              <li key={log.id} className="flex gap-3 text-sm">
                <span className="w-40 shrink-0 font-mono text-xs leading-5 text-stone-500">
                  {formatCampLocalTime(log.createdAt, camp.timezone, { locale })}
                </span>
                <span className="text-stone-700">{log.summary}</span>
              </li>
            ))}
          </ol>
        )}
        {logs.length > 0 && can(viewer, "audit.view") ? (
          <Link href={`/audit?camp=${camp.id}`} className="btn-ghost mt-3 px-2 py-1 text-xs">
            {t("camp.fullAudit")}
          </Link>
        ) : null}
      </section>
    </div>
  );
}
