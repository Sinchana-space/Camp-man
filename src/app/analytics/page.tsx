import type { Metadata } from "next";
import { HorizontalBarChart, OccupancyLineChart } from "@/components/charts";
import { Icon3d } from "@/components/ui";
import { getAlertsByCamp, getCampSummaries, getOccupancySeries, getRepairSpeed } from "@/db/queries";
import { getT } from "@/i18n/server";
import { ALERT_CATEGORIES, isOneOf } from "@/lib/constants";
import { can } from "@/lib/permissions";
import { requireUser } from "@/server/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Analytics" };

const RANGES = [30, 90, 180] as const;

function TableView({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="mt-4 text-sm">
      <summary className="cursor-pointer text-xs font-semibold text-stone-500 hover:text-ink">{caption}</summary>
      <div className="mt-2 max-h-72 overflow-auto rounded-xl ring-1 ring-stone-200">
        <table className="w-full text-start text-xs">
          <thead className="sticky top-0 bg-stone-50">
            <tr>
              {head.map((h) => (
                <th key={h} className="px-3 py-2 text-start font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j} className="px-3 py-1.5 tabular">
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireUser("/analytics");
  const t = await getT();
  if (!can(viewer, "analytics.view")) return <p className="card p-6 text-sm text-stone-600">{t("common.noPermission")}</p>;
  const params = await searchParams;
  const daysParam = Number(params.days);
  const days = (RANGES as readonly number[]).includes(daysParam) ? daysParam : 90;

  const [camps, series, speedByCategory, speedByCamp, byCamp] = await Promise.all([
    getCampSummaries(),
    getOccupancySeries(days),
    getRepairSpeed("category", days),
    getRepairSpeed("camp", days),
    getAlertsByCamp(days),
  ]);

  const dayList = [...new Set(series.map((p) => p.day))];
  const lineSeries = camps.slice(0, 5).map((c) => ({
    id: c.id,
    label: c.code,
    values: dayList.map((d) => {
      const occ = series.find((p) => p.day === d && p.campId === c.id)?.occupied ?? 0;
      return c.totalBeds ? Math.min(100, (occ / c.totalBeds) * 100) : 0;
    }),
  }));
  const avgOccupancy =
    lineSeries.length && dayList.length
      ? Math.round(lineSeries.reduce((a, s) => a + s.values.reduce((x, y) => x + y, 0) / s.values.length, 0) / lineSeries.length)
      : 0;
  const totalResolved = speedByCategory.reduce((a, r) => a + r.resolved, 0);
  const weightedAvg = totalResolved ? speedByCategory.reduce((a, r) => a + r.avgHours * r.resolved, 0) / totalResolved : 0;
  const alertsTotal = byCamp.reduce((a, r) => a + r.n, 0);
  const campName = (id: string) => camps.find((c) => c.id === id)?.code ?? "?";

  const categoryKeys = ALERT_CATEGORIES.map((c) => ({ key: c, label: t(`category.${c}` as const) }));
  const alertRows = camps
    .map((c) => {
      const segs = ALERT_CATEGORIES.map((cat) => ({
        key: cat,
        label: t(`category.${cat}` as const),
        value: byCamp.find((r) => r.campId === c.id && r.category === cat)?.n ?? 0,
      }));
      const total = segs.reduce((a, s) => a + s.value, 0);
      return { label: `${c.code} · ${c.name}`, segments: segs, endLabel: String(total), total };
    })
    .sort((a, b) => b.total - a.total);

  return (
    <div className="space-y-6">
      <section className="card flex flex-wrap items-center gap-4 p-6">
        <Icon3d name="chart" size={56} />
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-extrabold tracking-tight">{t("analytics.title")}</h1>
          <p className="text-stone-600">{t("analytics.subtitle")}</p>
        </div>
        <nav className="flex gap-1 rounded-xl bg-stone-100 p-1" aria-label={t("analytics.range")}>
          {RANGES.map((r) => (
            <a
              key={r}
              href={`/analytics?days=${r}`}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${r === days ? "bg-white text-ink shadow-sm" : "text-stone-500 hover:text-ink"}`}
              aria-current={r === days ? "page" : undefined}
            >
              {t("analytics.days", { n: r })}
            </a>
          ))}
        </nav>
      </section>

      <section className="grid gap-3 sm:grid-cols-3" aria-label={t("overview.keyFigures")}>
        {[
          { label: t("analytics.avgOccupancy"), value: `${avgOccupancy}%`, icon: "boy" as const },
          { label: t("analytics.avgRepair"), value: totalResolved ? `${weightedAvg.toFixed(1)} h` : "—", icon: "tool" as const },
          { label: t("analytics.alertsRaised"), value: String(alertsTotal), icon: "bell" as const },
        ].map((k) => (
          <div key={k.label} className="card flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">{k.label}</p>
              <p className="mt-1 text-3xl font-extrabold tabular">{k.value}</p>
            </div>
            <Icon3d name={k.icon} size={44} />
          </div>
        ))}
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-bold">{t("analytics.occupancyTitle")}</h2>
        <p className="mb-4 text-sm text-stone-500">{t("analytics.occupancyHint")}</p>
        {dayList.length ? <OccupancyLineChart days={dayList} series={lineSeries} /> : <p className="text-sm text-stone-500">{t("analytics.noData")}</p>}
        <TableView
          caption={t("analytics.showTable")}
          head={[t("analytics.day"), ...lineSeries.map((s) => s.label)]}
          rows={dayList.map((d, i) => [d, ...lineSeries.map((s) => `${Math.round(s.values[i] ?? 0)}%`)])}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="text-lg font-bold">{t("analytics.speedTitle")}</h2>
          <p className="mb-4 text-sm text-stone-500">{t("analytics.speedHint")}</p>
          {speedByCategory.length === 0 ? (
            <p className="text-sm text-stone-500">{t("analytics.noData")}</p>
          ) : (
            <HorizontalBarChart
              unit=" h"
              keys={[{ key: "median", label: t("analytics.median") }]}
              rows={speedByCategory.map((r) => ({
                label: isOneOf(ALERT_CATEGORIES, r.key) ? t(`category.${r.key}` as const) : r.key,
                segments: [{ key: "median", label: t("analytics.median"), value: r.medianHours }],
                endLabel: `${r.medianHours} h`,
              }))}
            />
          )}
          <TableView
            caption={t("analytics.showTable")}
            head={[t("field.category"), t("analytics.resolved"), t("analytics.median"), t("analytics.average")]}
            rows={speedByCategory.map((r) => [isOneOf(ALERT_CATEGORIES, r.key) ? t(`category.${r.key}` as const) : r.key, r.resolved, `${r.medianHours} h`, `${r.avgHours} h`])}
          />
          {speedByCamp.length ? (
            <TableView
              caption={t("analytics.speedByCamp")}
              head={[t("field.camp"), t("analytics.resolved"), t("analytics.median"), t("analytics.average")]}
              rows={speedByCamp.map((r) => [campName(r.key), r.resolved, `${r.medianHours} h`, `${r.avgHours} h`])}
            />
          ) : null}
        </section>

        <section className="card p-5">
          <h2 className="text-lg font-bold">{t("analytics.alertsTitle")}</h2>
          <p className="mb-4 text-sm text-stone-500">{t("analytics.alertsHint")}</p>
          {alertsTotal === 0 ? (
            <p className="text-sm text-stone-500">{t("analytics.noData")}</p>
          ) : (
            <HorizontalBarChart keys={categoryKeys} rows={alertRows} />
          )}
          <TableView
            caption={t("analytics.showTable")}
            head={[t("field.camp"), ...categoryKeys.map((k) => k.label), t("analytics.total")]}
            rows={alertRows.map((r) => [r.label, ...r.segments.map((s) => s.value), r.total])}
          />
        </section>
      </div>
    </div>
  );
}
