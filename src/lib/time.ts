/**
 * Timezone-safe formatting helpers.
 *
 * Every function here tolerates bad input: an invalid IANA zone falls back to
 * UTC and an invalid date renders as a dash, so a bad row in the database can
 * never crash a page.
 */

export const FALLBACK_TIMEZONE = "UTC";
export const DISPLAY_LOCALE = "en-GB";

const validityCache = new Map<string, boolean>();
const formatterCache = new Map<string, Intl.DateTimeFormat>();

export function isValidTimeZone(timezone: unknown): timezone is string {
  if (typeof timezone !== "string" || timezone.trim() === "") return false;
  const cached = validityCache.get(timezone);
  if (cached !== undefined) return cached;
  let valid: boolean;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    valid = true;
  } catch {
    valid = false;
  }
  validityCache.set(timezone, valid);
  return valid;
}

/** Returns the zone if it is a valid IANA identifier, otherwise UTC. */
export function resolveTimeZone(timezone: string | null | undefined): string {
  return isValidTimeZone(timezone) ? timezone : FALLBACK_TIMEZONE;
}

export type DateInput = Date | string | number | null | undefined;

export function toValidDate(input: DateInput): Date | null {
  if (input === null || input === undefined || input === "") return null;
  const date = input instanceof Date ? input : new Date(input);
  return Number.isNaN(date.getTime()) ? null : date;
}

function getFormatter(timezone: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${timezone}|${JSON.stringify(options)}`;
  const cached = formatterCache.get(key);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat(DISPLAY_LOCALE, { ...options, timeZone: timezone });
  formatterCache.set(key, formatter);
  return formatter;
}

export interface FormatCampTimeOptions {
  /** Include the calendar date (e.g. "05 Dec 2026"). Default true. */
  withDate?: boolean;
  /** Include seconds. Default false. */
  withSeconds?: boolean;
  /** Append the UTC offset (e.g. "UTC+5:30"). Default false. */
  withOffset?: boolean;
  /** Month-name language. Default "en". */
  locale?: TimeLocale;
}

export type TimeLocale = "en";

/** Hand-written names so output never depends on the runtime's ICU version. */
const MONTHS: Record<TimeLocale, readonly string[]> = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};
const WEEKDAYS: Record<TimeLocale, readonly string[]> = {
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
};
const LIST_COMMA: Record<TimeLocale, string> = { en: "," };

export interface ZonedParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number; // 0-23
  minute: number;
  second: number;
  weekday: number; // 0 = Sunday
}

/**
 * Wall-clock parts of `date` in `timezone`, using only numeric Intl output.
 * Text is assembled by hand below, so server (Node ICU) and browser (its own
 * ICU) always produce byte-identical strings: no hydration mismatches.
 */
export function getZonedParts(date: Date, timezone: string | null | undefined): ZonedParts {
  const zone = resolveTimeZone(timezone);
  const formatter = getFormatter(zone, {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hourCycle: "h23",
  });
  const map: Record<string, number> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== "literal") map[part.type] = Number(part.value);
  }
  const year = map.year ?? date.getUTCFullYear();
  const month = map.month ?? date.getUTCMonth() + 1;
  const day = map.day ?? date.getUTCDate();
  return {
    year,
    month,
    day,
    hour: (map.hour ?? 0) % 24,
    minute: map.minute ?? 0,
    second: map.second ?? 0,
    weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay(),
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Formats a moment in a camp's local time.
 * `formatCampLocalTime(new Date(), "Asia/Kolkata")` -> "05 Dec 2026, 14:51"
 */
export function formatCampLocalTime(
  date: DateInput,
  timezone: string | null | undefined,
  options: FormatCampTimeOptions = {},
): string {
  const valid = toValidDate(date);
  if (!valid) return "—";
  const { withDate = true, withSeconds = false, withOffset = false, locale = "en" } = options;
  try {
    const p = getZonedParts(valid, timezone);
    const time = `${pad(p.hour)}:${pad(p.minute)}${withSeconds ? `:${pad(p.second)}` : ""}`;
    const datePart = withDate ? `${pad(p.day)} ${MONTHS[locale][p.month - 1] ?? ""} ${p.year}${LIST_COMMA[locale]} ` : "";
    const offset = withOffset ? ` ${getUtcOffsetLabel(timezone, valid)}` : "";
    return `${datePart}${time}${offset}`;
  } catch {
    return valid.toISOString();
  }
}

/** Just the clock face, e.g. "14:51:07". */
export function formatClockTime(date: DateInput, timezone: string | null | undefined): string {
  return formatCampLocalTime(date, timezone, { withDate: false, withSeconds: true });
}

/** Weekday + date line for a clock, e.g. "Sat, 05 Dec". */
export function formatClockDate(date: DateInput, timezone: string | null | undefined, locale: TimeLocale = "en"): string {
  const valid = toValidDate(date);
  if (!valid) return "—";
  try {
    const p = getZonedParts(valid, timezone);
    return `${WEEKDAYS[locale][p.weekday] ?? ""}${LIST_COMMA[locale]} ${pad(p.day)} ${MONTHS[locale][p.month - 1] ?? ""}`;
  } catch {
    return "—";
  }
}

/** UTC offset label for a zone at a given moment, e.g. "UTC+9" or "UTC+5:30". Computed numerically. */
export function getUtcOffsetLabel(timezone: string | null | undefined, at: DateInput = new Date()): string {
  const valid = toValidDate(at) ?? new Date();
  try {
    const p = getZonedParts(valid, timezone);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    const minutes = Math.round((asUtc - Math.floor(valid.getTime() / 1000) * 1000) / 60_000);
    if (minutes === 0) return "UTC";
    const sign = minutes > 0 ? "+" : "-";
    const abs = Math.abs(minutes);
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return `UTC${sign}${h}${m ? `:${pad(m)}` : ""}`;
  } catch {
    return "UTC";
  }
}

/** Hour of day (0-23) in the camp's zone; used to show a day/night indicator. */
export function getLocalHour(date: DateInput, timezone: string | null | undefined): number {
  const valid = toValidDate(date);
  if (!valid) return 0;
  try {
    return getZonedParts(valid, timezone).hour;
  } catch {
    return 0;
  }
}

/** "3h ago", "2d ago" relative to `now`. Deterministic given both inputs. */
export function formatRelative(date: DateInput, now: Date): string {
  const valid = toValidDate(date);
  if (!valid) return "—";
  const diffMs = now.getTime() - valid.getTime();
  const abs = Math.abs(diffMs);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const suffix = diffMs >= 0 ? "ago" : "from now";
  if (abs < minute) return "just now";
  if (abs < hour) return `${Math.round(abs / minute)}m ${suffix}`;
  if (abs < day) return `${Math.round(abs / hour)}h ${suffix}`;
  return `${Math.round(abs / day)}d ${suffix}`;
}
