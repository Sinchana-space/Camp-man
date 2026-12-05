"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import { cx } from "@/lib/ui-styles";

const WATCHED_TABLES = ["beds", "workers", "repair_alerts", "camp_audit_logs"] as const;
const POLL_MS = 15_000;

/**
 * Keeps every open screen current without a manual refresh.
 * - Supabase Realtime (postgres_changes) when Supabase is configured.
 * - Otherwise (or if Realtime can't connect) polls /api/live for a change token.
 * Either way the page re-renders with router.refresh(), keeping client state.
 */
export function LiveSync() {
  const router = useRouter();
  const t = useT();
  const [mode, setMode] = useState<"realtime" | "polling" | "off">("off");
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const scheduleRefresh = () => {
      clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(() => router.refresh(), 700);
    };

    let cancelled = false;
    let pollTimer: ReturnType<typeof setInterval> | undefined;
    let lastVersion: string | null = null;

    const poll = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/live", { cache: "no-store" });
        if (!res.ok) return;
        const { version } = (await res.json()) as { version?: string };
        if (!version) return;
        if (lastVersion !== null && version !== lastVersion) scheduleRefresh();
        lastVersion = version;
      } catch {
        // Offline or server restarting: try again next tick.
      }
    };
    const startPolling = () => {
      if (cancelled || pollTimer) return;
      setMode("polling");
      void poll();
      pollTimer = setInterval(() => void poll(), POLL_MS);
    };

    const supabase = getSupabaseBrowserClient();
    const channel = supabase?.channel("camp-man-live");
    if (supabase && channel) {
      for (const table of WATCHED_TABLES) {
        channel.on("postgres_changes", { event: "*", schema: "public", table }, scheduleRefresh);
      }
      channel.subscribe((status) => {
        if (cancelled) return;
        if (status === "SUBSCRIBED") setMode("realtime");
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") startPolling();
      });
    } else {
      startPolling();
    }

    const onVisible = () => document.visibilityState === "visible" && void poll();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearInterval(pollTimer);
      clearTimeout(refreshTimer.current);
      document.removeEventListener("visibilitychange", onVisible);
      if (supabase && channel) void supabase.removeChannel(channel);
    };
  }, [router]);

  return (
    <span className="inline-flex items-center gap-1.5" title={mode === "realtime" ? t("live.realtimeTitle") : t("live.pollingTitle")}>
      <span className={cx("size-2 rounded-full", mode === "off" ? "bg-stone-300" : "animate-pulse bg-emerald-500")} />
      {mode === "realtime" ? t("live.realtime") : mode === "polling" ? t("live.polling") : t("live.connecting")}
    </span>
  );
}
