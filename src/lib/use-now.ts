"use client";

import { useSyncExternalStore } from "react";

/**
 * A single shared 1-second ticker for every live clock on the page.
 *
 * The server snapshot is `null`, so server HTML and the first client render
 * agree (both show a placeholder) and real time appears right after
 * hydration: no hydration mismatches, no per-clock intervals.
 */
const listeners = new Set<() => void>();
let current = Date.now();
let timeout: ReturnType<typeof setTimeout> | undefined;
let interval: ReturnType<typeof setInterval> | undefined;

function emit(): void {
  current = Date.now();
  for (const listener of listeners) listener();
}

function start(): void {
  // Align ticks to the start of each wall-clock second so seconds flip in sync.
  timeout = setTimeout(() => {
    emit();
    interval = setInterval(emit, 1000);
  }, 1000 - (Date.now() % 1000));
}

function stop(): void {
  if (timeout) clearTimeout(timeout);
  if (interval) clearInterval(interval);
  timeout = undefined;
  interval = undefined;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) {
    current = Date.now();
    start();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) stop();
  };
}

const getSnapshot = (): number => current;
const getServerSnapshot = (): null => null;

/** Current epoch ms on the client (ticking every second), `null` during SSR/hydration. */
export function useNow(): number | null {
  return useSyncExternalStore<number | null>(subscribe, getSnapshot, getServerSnapshot);
}
