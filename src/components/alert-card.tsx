import Link from "next/link";
import type { TFunction } from "@/i18n/translate";
import { formatCampLocalTime, type TimeLocale } from "@/lib/time";
import type { AlertListItem } from "@/lib/types";
import { ALERT_STATUS_STYLE, CATEGORY_ICON, PRIORITY_EDGE, PRIORITY_STYLE, cx } from "@/lib/ui-styles";
import { AlertStatusActions } from "./alert-status-actions";
import { Badge, Icon3d } from "./ui";

export function alertLocation(alert: AlertListItem, t: TFunction): string {
  if (alert.bedCode) return `${t("common.bed")} ${alert.bedCode}`;
  if (alert.roomNumber) return `${t("common.room")} ${alert.roomNumber}`;
  return t("alert.commonArea");
}

export function AlertCard({ alert, t, locale, showCamp = true }: { alert: AlertListItem; t: TFunction; locale: TimeLocale; showCamp?: boolean }) {
  return (
    <article
      className={cx(
        "card flex flex-col gap-3 border-s-4 p-4 sm:flex-row sm:items-start",
        PRIORITY_EDGE[alert.priority],
        alert.status === "resolved" && "opacity-70",
      )}
    >
      <Icon3d name={alert.priority === "critical" ? "fire" : CATEGORY_ICON[alert.category]} size={44} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge className={PRIORITY_STYLE[alert.priority]}>{t(`priority.${alert.priority}` as const)}</Badge>
          <Badge className={ALERT_STATUS_STYLE[alert.status]}>{t(`alertStatus.${alert.status}` as const)}</Badge>
          <Badge className="bg-stone-50 text-stone-600 ring-stone-500/20">{t(`category.${alert.category}` as const)}</Badge>
        </div>
        <h3 className="mt-1.5 font-semibold leading-snug text-ink">{alert.title}</h3>
        {alert.description ? <p className="mt-0.5 line-clamp-2 text-sm text-stone-600">{alert.description}</p> : null}
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-stone-500">
          {showCamp ? (
            <Link href={`/camps/${alert.campId}`} className="font-semibold text-stone-700 hover:text-brand-700">
              {alert.campCode} · {alert.campName}
            </Link>
          ) : null}
          <span>{alertLocation(alert, t)}</span>
          <span>{t("alert.by", { name: alert.reportedBy })}</span>
          <span title={alert.campTimezone}>
            {t("alert.reportedAt", { time: formatCampLocalTime(alert.createdAt, alert.campTimezone, { locale }) })}
          </span>
          {alert.resolvedAt ? (
            <span>{t("alert.resolvedAt", { time: formatCampLocalTime(alert.resolvedAt, alert.campTimezone, { locale }) })}</span>
          ) : null}
        </p>
      </div>
      <div className="shrink-0 sm:self-center">
        <AlertStatusActions alertId={alert.id} campId={alert.campId} status={alert.status} compact />
      </div>
    </article>
  );
}
