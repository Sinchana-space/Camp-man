"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { signOut } from "@/actions/auth-actions";
import { setTheme } from "@/actions/preference-actions";
import { useI18n } from "@/i18n/client";
import { THEMES, type Theme } from "@/i18n/config";
import type { MessageKey } from "@/i18n/dictionaries/en";
import { can } from "@/lib/permissions";
import type { CampOption } from "@/lib/types";
import { cx } from "@/lib/ui-styles";
import { PeepAvatar, Spinner } from "./ui";
import { useViewer } from "./viewer";

interface NavLink {
  href: string;
  match?: string;
  label: MessageKey;
  show: boolean;
}

export function NavLinks() {
  const pathname = usePathname();
  const { t } = useI18n();
  const viewer = useViewer();
  const links: NavLink[] = [
    { href: "/", label: "nav.overview", show: true },
    { href: "/workers", label: "nav.workers", show: true },
    { href: "/alerts", label: "nav.alerts", show: true },
    { href: "/analytics", label: "nav.analytics", show: can(viewer, "analytics.view") },
    { href: "/audit", label: "nav.audit", show: can(viewer, "audit.view") },
    { href: "/admin/users", match: "/admin", label: "nav.users", show: viewer?.role === "admin" },
  ];
  return (
    <nav className="-mx-1 flex items-center gap-1 overflow-x-auto px-1" aria-label={t("nav.main")}>
      {links
        .filter((l) => l.show)
        .map((link) => {
          const active = link.href === "/" ? pathname === "/" : pathname.startsWith(link.match ?? link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={cx(
                "whitespace-nowrap rounded-xl px-3 py-1.5 text-sm font-semibold transition",
                active ? "bg-snow/15 text-snow" : "text-[#c9c7c3] hover:bg-snow/10 hover:text-snow",
              )}
              aria-current={active ? "page" : undefined}
            >
              {t(link.label)}
            </Link>
          );
        })}
    </nav>
  );
}

/**
 * "All Camps" goes to the overview, a camp goes to its workspace.
 * On the alerts page the switcher filters alerts by camp instead.
 */
export function CampSwitcher({ camps }: { camps: CampOption[] }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();

  const onAlerts = pathname.startsWith("/alerts");
  const match = /^\/camps\/([^/]+)/.exec(pathname);
  const value = onAlerts ? (searchParams.get("camp") ?? "") : (match?.[1] ?? "");

  function onChange(next: string) {
    startTransition(() => {
      if (onAlerts) {
        const params = new URLSearchParams(searchParams.toString());
        if (next) params.set("camp", next);
        else params.delete("camp");
        const qs = params.toString();
        router.push(qs ? `/alerts?${qs}` : "/alerts");
      } else {
        router.push(next ? `/camps/${next}` : "/");
      }
    });
  }

  return (
    <label className="relative flex items-center">
      <span className="sr-only">{t("nav.switchCamp")}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-44 appearance-none rounded-xl border border-snow/15 bg-snow/10 py-1.5 ps-3 pe-8 text-sm font-semibold text-snow transition hover:bg-snow/15 focus:outline-none focus:ring-2 focus:ring-brand-500 sm:w-56"
      >
        <option value="" className="bg-white text-ink">
          {t("nav.allCamps")}
        </option>
        {camps.map((camp) => (
          <option key={camp.id} value={camp.id} className="bg-white text-ink">
            {camp.code} · {camp.name}
            {camp.status === "inactive" ? ` (${t("campStatus.inactive")})` : ""}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute end-2.5 text-[#c9c7c3]">
        {pending ? (
          <Spinner className="size-3.5" />
        ) : (
          <svg viewBox="0 0 20 20" className="size-4" fill="currentColor" aria-hidden="true">
            <path d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z" />
          </svg>
        )}
      </span>
    </label>
  );
}

/** Avatar button with language, theme and sign-out. */
export function UserMenu({ theme }: { theme: Theme }) {
  const viewer = useViewer();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!viewer) return null;
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-xl p-1 pe-2 text-snow transition hover:bg-snow/10"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <PeepAvatar seed={viewer.email} size={30} />
        <span className="hidden text-start leading-tight md:block">
          <span className="block max-w-32 truncate text-xs font-semibold">{viewer.name}</span>
          <span className="block text-[10px] text-[#c9c7c3]">{t(`role.${viewer.role}` as const)}</span>
        </span>
        {pending ? <Spinner className="size-3.5" /> : null}
      </button>
      {open ? (
        <div className="absolute end-0 z-50 mt-2 w-64 animate-pop-in rounded-2xl border border-stone-200 bg-white p-3 text-ink shadow-xl" role="menu">
          <p className="truncate text-sm font-semibold">{viewer.name}</p>
          <p className="truncate text-xs text-stone-500">{viewer.email}</p>
          <p className="mt-1 text-xs font-semibold text-brand-700">{t(`role.${viewer.role}` as const)}</p>
          <div className="mt-3 space-y-2 border-t border-stone-100 pt-3">
            <label className="block text-xs font-semibold text-stone-500">
              {t("prefs.theme")}
              <select className="field mt-1" value={theme} onChange={(e) => startTransition(() => setTheme(e.target.value))}>
                {THEMES.map((th) => (
                  <option key={th} value={th}>
                    {t(`theme.${th}` as const)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <form action={signOut} className="mt-3 border-t border-stone-100 pt-3">
            <button type="submit" className="btn-secondary w-full" role="menuitem">
              {t("auth.signOut")}
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
