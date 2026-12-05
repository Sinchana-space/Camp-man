"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { useT } from "@/i18n/client";
import { ALERT_CATEGORIES, ALERT_PRIORITIES, ALERT_STATUSES } from "@/lib/constants";
import type { CampOption } from "@/lib/types";
import { Spinner } from "./ui";

const KEYS = ["camp", "status", "priority", "category", "q"] as const;
type FilterKey = (typeof KEYS)[number];

/** URL-driven filters so every view is shareable and server-rendered. */
export function AlertsFilters({ camps }: { camps: CampOption[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const t = useT();
  const urlQuery = searchParams.get("q") ?? "";
  const [query, setQuery] = useState(urlQuery);

  // Keep the box in sync when the URL changes from elsewhere (e.g. "Clear").
  useEffect(() => {
    setQuery(urlQuery);
  }, [urlQuery]);

  function update(key: FilterKey, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    const qs = params.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  // Debounced search.
  useEffect(() => {
    if (query === urlQuery) return;
    const t = setTimeout(() => update("q", query.trim()), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- update is recreated each render; query drives this effect
  }, [query]);

  const hasFilters = KEYS.some((k) => searchParams.get(k));

  return (
    <div className="card grid gap-3 p-4 md:grid-cols-[1.5fr_repeat(4,1fr)_auto] md:items-end">
      <label className="block">
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-500">{t("common.search")}</span>
        <span className="relative block">
          <input
            type="search"
            className="field pe-8"
            placeholder={t("alerts.searchPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {pending ? <Spinner className="absolute end-2.5 top-2.5 text-stone-400" /> : null}
        </span>
      </label>
      <Select label={t("field.camp")} value={searchParams.get("camp") ?? ""} onChange={(v) => update("camp", v)}>
        <option value="">{t("nav.allCamps")}</option>
        {camps.map((c) => (
          <option key={c.id} value={c.id}>
            {c.code} · {c.name}
          </option>
        ))}
      </Select>
      <Select label={t("field.status")} value={searchParams.get("status") ?? ""} onChange={(v) => update("status", v)}>
        <option value="">{t("alerts.anyStatus")}</option>
        <option value="unresolved">{t("alerts.unresolved")}</option>
        {ALERT_STATUSES.map((s) => (
          <option key={s} value={s}>
            {t(`alertStatus.${s}` as const)}
          </option>
        ))}
      </Select>
      <Select label={t("field.priority")} value={searchParams.get("priority") ?? ""} onChange={(v) => update("priority", v)}>
        <option value="">{t("alerts.anyPriority")}</option>
        {[...ALERT_PRIORITIES].reverse().map((p) => (
          <option key={p} value={p}>
            {t(`priority.${p}` as const)}
          </option>
        ))}
      </Select>
      <Select label={t("field.category")} value={searchParams.get("category") ?? ""} onChange={(v) => update("category", v)}>
        <option value="">{t("alerts.anyCategory")}</option>
        {ALERT_CATEGORIES.map((c) => (
          <option key={c} value={c}>
            {t(`category.${c}` as const)}
          </option>
        ))}
      </Select>
      <button
        type="button"
        className="btn-ghost"
        disabled={!hasFilters}
        onClick={() => startTransition(() => router.replace(pathname, { scroll: false }))}
      >
        {t("common.clear")}
      </button>
    </div>
  );
}

function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-500">{label}</span>
      <select className="field" value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </label>
  );
}
