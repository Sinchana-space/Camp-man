import type { Metadata } from "next";
import Link from "next/link";
import { Badge, EmptyState, Icon3d } from "@/components/ui";
import { getAuditPage, getCampOptions } from "@/db/queries";
import { getLocale, getT } from "@/i18n/server";
import { AUDIT_ACTIONS, isOneOf } from "@/lib/constants";
import { can } from "@/lib/permissions";
import { formatCampLocalTime } from "@/lib/time";
import { requireUser } from "@/server/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Audit log" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

const ACTION_TONE: Record<string, string> = {
  worker_assigned: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  worker_transferred_in: "bg-violet-50 text-violet-700 ring-violet-600/20",
  worker_transferred_out: "bg-violet-50 text-violet-700 ring-violet-600/20",
  worker_checked_out: "bg-stone-100 text-stone-700 ring-stone-500/20",
  bed_status_changed: "bg-amber-50 text-amber-800 ring-amber-600/20",
  alert_created: "bg-rose-50 text-rose-700 ring-rose-600/20",
  alert_status_changed: "bg-blue-50 text-blue-700 ring-blue-600/20",
};

export default async function AuditPage({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireUser("/audit");
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  if (!can(viewer, "audit.view")) return <p className="card p-6 text-sm text-stone-600">{t("common.noPermission")}</p>;

  const p = await searchParams;
  const camp = str(p.camp);
  const action = str(p.action);
  const from = str(p.from);
  const to = str(p.to);
  const q = str(p.q).slice(0, 100);
  const page = Math.max(1, Number(str(p.page)) || 1);
  const filters = {
    campId: /^[0-9a-f-]{36}$/i.test(camp) ? camp : undefined,
    actionType: isOneOf(AUDIT_ACTIONS, action) ? action : undefined,
    from: isDate(from) ? from : undefined,
    to: isDate(to) ? to : undefined,
    q: q || undefined,
    page,
  };
  const [result, camps] = await Promise.all([getAuditPage(filters), getCampOptions()]);
  const qs = (overrides: Record<string, string | number>) => {
    const sp = new URLSearchParams();
    const base: Record<string, string | number | undefined> = { camp: filters.campId, action: filters.actionType, from: filters.from, to: filters.to, q: filters.q, page };
    for (const [k, v] of Object.entries({ ...base, ...overrides })) if (v !== undefined && v !== "") sp.set(k, String(v));
    return `/audit?${sp.toString()}`;
  };

  return (
    <div className="space-y-6">
      <section className="card flex flex-wrap items-center gap-4 p-6">
        <Icon3d name="calender" size={56} />
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-extrabold tracking-tight">{t("audit.title")}</h1>
          <p className="text-stone-600">{t("audit.subtitle", { n: result.total })}</p>
        </div>
      </section>

      <form className="card grid gap-3 p-4 md:grid-cols-[1.5fr_1fr_1fr_1fr_1fr_auto] md:items-end" role="search">
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-500">{t("common.search")}</span>
          <input name="q" defaultValue={q} className="field" placeholder={t("audit.searchPlaceholder")} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-500">{t("field.camp")}</span>
          <select name="camp" defaultValue={filters.campId ?? ""} className="field">
            <option value="">{t("nav.allCamps")}</option>
            {camps.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} · {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-500">{t("audit.action")}</span>
          <select name="action" defaultValue={filters.actionType ?? ""} className="field">
            <option value="">{t("audit.anyAction")}</option>
            {AUDIT_ACTIONS.map((a) => (
              <option key={a} value={a}>
                {t(`auditAction.${a}` as const)}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-500">{t("audit.from")}</span>
          <input type="date" name="from" defaultValue={filters.from ?? ""} className="field" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-500">{t("audit.to")}</span>
          <input type="date" name="to" defaultValue={filters.to ?? ""} className="field" />
        </label>
        <div className="flex gap-2">
          <button type="submit" className="btn-primary">
            {t("common.apply")}
          </button>
          <Link href="/audit" className="btn-ghost">
            {t("common.clear")}
          </Link>
        </div>
      </form>

      {result.rows.length === 0 ? (
        <div className="card">
          <EmptyState illustration="no-data" title={t("audit.empty")} description={t("alerts.noMatchHint")} />
        </div>
      ) : (
        <section className="card p-5">
          <ol className="relative space-y-4 border-s-2 border-stone-200 ps-5">
            {result.rows.map((r) => (
              <li key={r.id} className="relative">
                <span className="absolute -start-[27px] top-1.5 size-3 rounded-full bg-brand-500 ring-4 ring-white" />
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                  <span className="font-mono">{formatCampLocalTime(r.createdAt, r.campTimezone, { locale })}</span>
                  <Link href={`/camps/${r.campId}`} className="font-semibold text-stone-700 hover:text-brand-700">
                    {r.campCode}
                  </Link>
                  <Badge className={ACTION_TONE[r.actionType] ?? "bg-stone-50 text-stone-600 ring-stone-500/20"}>{t(`auditAction.${r.actionType}` as const)}</Badge>
                  {r.actor ? <span>{t("audit.by", { actor: r.actor })}</span> : null}
                </div>
                <p className="mt-1 text-sm text-ink">
                  {r.workerId ? (
                    <Link href={`/workers/${r.workerId}`} className="hover:text-brand-700">
                      {r.summary}
                    </Link>
                  ) : (
                    r.summary
                  )}
                </p>
              </li>
            ))}
          </ol>
          <nav className="mt-6 flex items-center justify-between text-sm" aria-label={t("audit.pagination")}>
            {page > 1 ? (
              <Link href={qs({ page: page - 1 })} className="btn-secondary">
                {t("audit.newer")}
              </Link>
            ) : (
              <span />
            )}
            <span className="text-stone-500">{t("audit.page", { page, pages: result.pages })}</span>
            {page < result.pages ? (
              <Link href={qs({ page: page + 1 })} className="btn-secondary">
                {t("audit.older")}
              </Link>
            ) : (
              <span />
            )}
          </nav>
        </section>
      )}
    </div>
  );
}
