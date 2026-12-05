import type { Metadata } from "next";
import { AdminTabs } from "@/components/admin-tabs";
import { RunOverdueButton } from "@/components/run-overdue-button";
import { Badge, EmptyState, Icon3d } from "@/components/ui";
import { getNotificationLog } from "@/db/queries";
import { getT } from "@/i18n/server";
import { ALERT_SLA_HOURS } from "@/lib/constants";
import { requireUser } from "@/server/auth";
import { configuredChannels } from "@/server/notify";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Notifications" };

const STATUS_TONE = {
  sent: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  failed: "bg-rose-50 text-rose-700 ring-rose-600/20",
  skipped: "bg-stone-100 text-stone-600 ring-stone-500/20",
} as const;

export default async function NotificationsPage() {
  const viewer = await requireUser("/admin/notifications");
  const t = await getT();
  if (viewer.role !== "admin") return <p className="card p-6 text-sm text-stone-600">{t("common.noPermission")}</p>;
  const [log, channels] = [await getNotificationLog(), configuredChannels()];

  return (
    <div className="space-y-6">
      <section className="card flex flex-wrap items-center gap-4 p-6">
        <Icon3d name="megaphone" size={56} />
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-extrabold tracking-tight">{t("notifications.title")}</h1>
          <p className="text-stone-600">
            {t("notifications.channels")}{" "}
            {channels.map((c) => (
              <Badge key={c.channel} className="me-1 bg-stone-100 text-stone-700 ring-stone-500/20">
                {t(`channel.${c.channel}` as const)} → {c.recipient}
              </Badge>
            ))}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            {t("notifications.sla", { critical: ALERT_SLA_HOURS.critical, high: ALERT_SLA_HOURS.high, medium: ALERT_SLA_HOURS.medium, low: ALERT_SLA_HOURS.low })}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <AdminTabs active="notifications" t={t} />
          <RunOverdueButton />
        </div>
      </section>
      {log.length === 0 ? (
        <div className="card">
          <EmptyState illustration="completed" title={t("notifications.empty")} description={t("notifications.emptyHint")} />
        </div>
      ) : (
        <ul className="card divide-y divide-stone-100">
          {log.map((n) => (
            <li key={n.id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
              <Badge className={STATUS_TONE[n.status]}>{t(`notifyStatus.${n.status}` as const)}</Badge>
              <Badge className="bg-stone-50 text-stone-600 ring-stone-500/20">{t(`channel.${n.channel}` as const)}</Badge>
              <span className="min-w-0 flex-1 truncate">{n.message}</span>
              <span className="text-xs text-stone-500">{t(`notifyKind.${n.kind}` as const)}</span>
              <span className="font-mono text-xs text-stone-400">{n.createdAt.replace("T", " ").slice(0, 16)} UTC</span>
              {n.error ? <p className="w-full text-xs text-rose-700">{n.error}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
