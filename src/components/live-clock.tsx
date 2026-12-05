"use client";

import Image from "next/image";
import { formatClockDate, formatClockTime, getLocalHour, getUtcOffsetLabel, isValidTimeZone, resolveTimeZone } from "@/lib/time";
import { cx } from "@/lib/ui-styles";
import { useNow } from "@/lib/use-now";
import { useI18n } from "@/i18n/client";

interface LiveClockProps {
  timezone: string;
  variant?: "card" | "inline" | "hero";
  className?: string;
}

/** Live local clock for a camp. Renders a stable placeholder until hydrated. */
export function LiveClock({ timezone, variant = "card", className }: LiveClockProps) {
  const now = useNow();
  const { locale, t } = useI18n();
  const zone = resolveTimeZone(timezone);
  const invalid = !isValidTimeZone(timezone);
  const time = now === null ? "--:--:--" : formatClockTime(now, zone);
  const date = now === null ? " " : formatClockDate(now, zone, locale);
  const offset = now === null ? "" : getUtcOffsetLabel(zone, now);
  const hour = now === null ? null : getLocalHour(now, zone);
  const isDay = hour !== null && hour >= 6 && hour < 18;

  const badge = (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset",
        invalid ? "bg-rose-50 text-rose-700 ring-rose-600/20" : "bg-stone-100 text-stone-700 ring-stone-500/20",
      )}
      title={invalid ? t("clock.invalidTzTitle", { tz: timezone }) : zone}
    >
      {invalid ? t("clock.invalidTz") : zone}
      {offset ? <span className="font-mono text-stone-500">{offset}</span> : null}
    </span>
  );

  if (variant === "inline") {
    return (
      <span className={cx("inline-flex items-center gap-2", className)}>
        <span className="font-mono text-sm font-semibold tabular">{time}</span>
        {badge}
      </span>
    );
  }

  return (
    <div className={cx("flex items-center gap-3", className)}>
      <div className={cx("relative grid shrink-0 place-items-center", variant === "hero" ? "size-14" : "size-11")}>
        {hour === null ? (
          <span className="size-full animate-pulse rounded-full bg-stone-100" />
        ) : (
          <Image
            src={`/illustrations/3dicons/${isDay ? "sun" : "moon"}.webp`}
            alt={isDay ? t("clock.day") : t("clock.night")}
            width={variant === "hero" ? 56 : 44}
            height={variant === "hero" ? 56 : 44}
            className="animate-fade-in"
          />
        )}
      </div>
      <div className="min-w-0">
        <div
          className={cx(
            "font-mono font-bold leading-none tracking-tight text-ink tabular",
            variant === "hero" ? "text-3xl sm:text-4xl" : "text-2xl",
          )}
          aria-live="off"
          dir="ltr"
        >
          {time}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-stone-500" dir="ltr">
          <span>{date}</span>
          {badge}
        </div>
      </div>
    </div>
  );
}
