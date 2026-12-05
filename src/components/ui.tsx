import Image from "next/image";
import type { ReactNode } from "react";
import { cx, type Icon3dName, type UndrawName } from "@/lib/ui-styles";

export function Badge({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** 3D icon from the bundled 3dicons set (CC0). */
export function Icon3d({ name, size = 40, className, alt = "" }: { name: Icon3dName; size?: number; className?: string; alt?: string }) {
  return (
    <Image
      src={`/illustrations/3dicons/${name}.webp`}
      alt={alt}
      width={size}
      height={size}
      className={cx("shrink-0 select-none object-contain", className)}
      draggable={false}
    />
  );
}

/** unDraw illustration (bundled SVG, recolored to the brand accent). */
export function Illustration({
  name,
  className,
  alt = "",
  priority = false,
}: {
  name: UndrawName;
  className?: string;
  alt?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src={`/illustrations/undraw/${name}.svg`}
      alt={alt}
      width={480}
      height={320}
      priority={priority}
      unoptimized
      className={cx("h-auto select-none", className)}
      draggable={false}
    />
  );
}

/** Open Peeps avatar, generated per seed by /api/avatar/[seed]. */
export function PeepAvatar({ seed, size = 40, className }: { seed: string; size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- dynamic SVG from our own route; no optimisation needed
    <img
      src={`/api/avatar/${encodeURIComponent(seed)}`}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      className={cx("shrink-0 rounded-full bg-brand-50 ring-1 ring-stone-200", className)}
    />
  );
}

export function EmptyState({
  illustration,
  title,
  description,
  action,
  className,
}: {
  illustration: UndrawName;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex flex-col items-center justify-center px-6 py-10 text-center", className)}>
      <Illustration name={illustration} className="mb-5 w-44 opacity-95 sm:w-52" />
      <p className="text-base font-semibold text-ink">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-sm text-stone-500">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function SectionHeader({
  title,
  description,
  icon,
  actions,
}: {
  title: string;
  description?: string;
  icon?: Icon3dName;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="flex items-center gap-3">
        {icon ? <Icon3d name={icon} size={36} /> : null}
        <div>
          <h2 className="text-lg font-bold tracking-tight text-ink">{title}</h2>
          {description ? <p className="text-sm text-stone-500">{description}</p> : null}
        </div>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function OccupancyBar({
  counts,
  total,
  className,
  label,
}: {
  counts: { occupied: number; reserved: number; maintenance: number; available: number };
  total: number;
  className?: string;
  label?: string;
}) {
  const pct = (n: number) => (total > 0 ? (n / total) * 100 : 0);
  return (
    <div className={cx("flex h-2.5 w-full overflow-hidden rounded-full bg-stone-100", className)} role="img" aria-label={label ?? `${counts.occupied}/${total}`}>
      <div className="bg-sky-500 transition-[width] duration-500" style={{ width: `${pct(counts.occupied)}%` }} />
      <div className="bg-violet-400 transition-[width] duration-500" style={{ width: `${pct(counts.reserved)}%` }} />
      <div className="bg-amber-400 transition-[width] duration-500" style={{ width: `${pct(counts.maintenance)}%` }} />
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cx("size-4 animate-spin", className)} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("animate-pulse rounded-xl bg-stone-200/70", className)} />;
}
