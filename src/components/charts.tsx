"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { cx } from "@/lib/ui-styles";

/** Categorical slots in fixed order (CSS vars switch light/dark steps). */
export const SERIES_COLORS = ["var(--viz-1)", "var(--viz-2)", "var(--viz-3)", "var(--viz-4)", "var(--viz-5)"] as const;

function useWidth<T extends HTMLElement>(initial: number) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => entry && setWidth(Math.max(280, Math.floor(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, width };
}

export interface LineSeries {
  id: string;
  label: string;
  values: number[]; // one per day, already in percent
}

function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
      {items.map((it) => (
        <li key={it.label} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: it.color }} />
          {it.label}
        </li>
      ))}
    </ul>
  );
}

/** Multi-series line chart (0–100%) with a crosshair tooltip and end-of-line labels. */
export function OccupancyLineChart({ days, series, height = 260 }: { days: string[]; series: LineSeries[]; height?: number }) {
  const t = useT();
  const { ref, width } = useWidth<HTMLDivElement>(720);
  const [hover, setHover] = useState<number | null>(null);
  const pad = { top: 12, right: 92, bottom: 26, left: 40 };
  const w = width - pad.left - pad.right;
  const h = height - pad.top - pad.bottom;
  const n = days.length;
  const x = (i: number) => pad.left + (n <= 1 ? 0 : (i / (n - 1)) * w);
  const y = (v: number) => pad.top + h - (Math.max(0, Math.min(100, v)) / 100) * h;
  const ticks = [0, 25, 50, 75, 100];
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(w / 90))));

  // Nudge end labels apart so they never overlap.
  const endLabels = useMemo(() => {
    const items = series
      .map((s, i) => ({ s, i, y: y(s.values[s.values.length - 1] ?? 0) }))
      .sort((a, b) => a.y - b.y);
    for (let k = 1; k < items.length; k += 1) {
      const prev = items[k - 1];
      const cur = items[k];
      if (prev && cur && cur.y - prev.y < 14) cur.y = prev.y + 14;
    }
    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- y depends on height only
  }, [series, height]);

  function onMove(e: React.PointerEvent<SVGRectElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const rel = (e.clientX - rect.left) / rect.width;
    setHover(Math.max(0, Math.min(n - 1, Math.round(rel * (n - 1)))));
  }

  return (
    <div className="space-y-3">
      <Legend items={series.map((s, i) => ({ label: s.label, color: SERIES_COLORS[i % SERIES_COLORS.length] ?? "var(--viz-1)" }))} />
      <div ref={ref} className="relative" dir="ltr">
        <svg width={width} height={height} role="img" aria-label={t("analytics.occupancyTitle")} className="block overflow-visible">
          {ticks.map((tk) => (
            <g key={tk}>
              <line x1={pad.left} x2={pad.left + w} y1={y(tk)} y2={y(tk)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={pad.left - 8} y={y(tk)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--viz-axis)">
                {tk}%
              </text>
            </g>
          ))}
          {days.map((d, i) =>
            i % labelEvery === 0 ? (
              <text key={d} x={x(i)} y={height - 6} textAnchor="middle" fontSize={11} fill="var(--viz-axis)">
                {d.slice(5)}
              </text>
            ) : null,
          )}
          {series.map((s, si) => (
            <polyline
              key={s.id}
              fill="none"
              stroke={SERIES_COLORS[si % SERIES_COLORS.length]}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
            />
          ))}
          {endLabels.map(({ s, i, y: ly }) => (
            <text key={s.id} x={pad.left + w + 8} y={ly} dy="0.32em" fontSize={11} fontWeight={600} fill="currentColor" className="text-stone-700">
              {s.label} {Math.round(s.values[s.values.length - 1] ?? 0)}%
              <tspan fill={SERIES_COLORS[i % SERIES_COLORS.length]}> ●</tspan>
            </text>
          ))}
          {hover !== null ? (
            <g pointerEvents="none">
              <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={pad.top + h} stroke="var(--viz-axis)" strokeDasharray="3 3" />
              {series.map((s, si) => (
                <circle
                  key={s.id}
                  cx={x(hover)}
                  cy={y(s.values[hover] ?? 0)}
                  r={4}
                  fill={SERIES_COLORS[si % SERIES_COLORS.length]}
                  stroke="var(--color-white)"
                  strokeWidth={2}
                />
              ))}
            </g>
          ) : null}
          <rect
            x={pad.left}
            y={pad.top}
            width={w}
            height={h}
            fill="transparent"
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
        {hover !== null ? (
          <div
            className="pointer-events-none absolute top-2 z-10 min-w-40 rounded-xl bg-ink px-3 py-2 text-xs text-canvas shadow-lg"
            style={{ left: Math.min(x(hover) + 12, width - 180) }}
          >
            <p className="mb-1 font-semibold">{days[hover]}</p>
            {series.map((s, si) => (
              <p key={s.id} className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-sm" style={{ background: SERIES_COLORS[si % SERIES_COLORS.length] }} />
                  {s.label}
                </span>
                <span className="tabular font-semibold">{(s.values[hover] ?? 0).toFixed(0)}%</span>
              </p>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export interface BarRow {
  label: string;
  segments: { key: string; label: string; value: number }[];
  /** Text shown at the bar's end, e.g. the total. */
  endLabel: string;
}

/** Horizontal bars (stacked when there are several segment keys) with per-segment hover tooltips. */
export function HorizontalBarChart({ rows, keys, unit = "" }: { rows: BarRow[]; keys: { key: string; label: string }[]; unit?: string }) {
  const [hover, setHover] = useState<{ row: number; key: string } | null>(null);
  const max = Math.max(1, ...rows.map((r) => r.segments.reduce((a, s) => a + s.value, 0)));
  const colorOf = (key: string) => SERIES_COLORS[Math.max(0, keys.findIndex((k) => k.key === key)) % SERIES_COLORS.length];

  return (
    <div className="space-y-3">
      {keys.length > 1 ? <Legend items={keys.map((k) => ({ label: k.label, color: colorOf(k.key) ?? "var(--viz-1)" }))} /> : null}
      <ul className="space-y-2.5">
        {rows.map((row, ri) => {
          const total = row.segments.reduce((a, s) => a + s.value, 0);
          return (
            <li key={row.label} className="grid grid-cols-[7.5rem_1fr] items-center gap-3 text-sm">
              <span className="truncate text-stone-700" title={row.label}>
                {row.label}
              </span>
              <div className="flex items-center gap-2">
                <div className="flex h-5 min-w-0 gap-[2px]" style={{ width: `${(total / max) * 85}%` }}>
                  {row.segments
                    .filter((s) => s.value > 0)
                    .map((s, si, arr) => {
                      const active = hover?.row === ri && hover.key === s.key;
                      return (
                        <span
                          key={s.key}
                          className={cx(
                            "relative h-full transition-opacity",
                            si === arr.length - 1 && "rounded-e-[4px]",
                            hover && !active && "opacity-50",
                          )}
                          style={{ width: `${(s.value / total) * 100}%`, background: colorOf(s.key), minWidth: 3 }}
                          onPointerEnter={() => setHover({ row: ri, key: s.key })}
                          onPointerLeave={() => setHover(null)}
                        >
                          {active ? (
                            <span className="pointer-events-none absolute bottom-full start-0 z-10 mb-1.5 whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-xs text-canvas shadow-lg">
                              {row.label}
                              {keys.length > 1 ? ` · ${s.label}` : ""}: <strong className="tabular">{s.value}{unit}</strong>
                            </span>
                          ) : null}
                        </span>
                      );
                    })}
                </div>
                <span className="shrink-0 text-xs font-semibold tabular text-stone-700">{row.endLabel}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
