import Link from "next/link";
import type { TFunction } from "@/i18n/translate";
import { cx } from "@/lib/ui-styles";

export function AdminTabs({ active, t }: { active: "users" | "notifications"; t: TFunction }) {
  return (
    <nav className="flex gap-1 rounded-xl bg-stone-100 p-1" aria-label={t("nav.users")}>
      {(
        [
          { key: "users", href: "/admin/users", label: t("users.tab") },
          { key: "notifications", href: "/admin/notifications", label: t("notifications.tab") },
        ] as const
      ).map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          className={cx("rounded-lg px-3 py-1.5 text-sm font-semibold", active === tab.key ? "bg-white text-ink shadow-sm" : "text-stone-500 hover:text-ink")}
          aria-current={active === tab.key ? "page" : undefined}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
