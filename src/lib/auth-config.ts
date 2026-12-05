/** Shared between proxy, server and client: no server-only imports. */
export const DEMO_SESSION_COOKIE = "cm_session";
export const THEME_COOKIE = "cm_theme";

export type AuthMode = "supabase" | "demo";

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

/**
 * `AUTH_MODE=supabase|demo` wins. Otherwise Supabase Auth is used whenever its
 * keys are set, and the built-in demo sign-in (pick a seeded user) otherwise.
 */
export function getAuthMode(): AuthMode {
  const explicit = process.env.AUTH_MODE;
  if (explicit === "supabase" || explicit === "demo") return explicit;
  return isSupabaseConfigured() ? "supabase" : "demo";
}

/** Paths reachable without signing in. */
export const PUBLIC_PATH_PREFIXES = [
  "/login",
  "/auth/",
  "/offline",
  "/api/avatar/",
  "/api/cron/",
  "/_next/",
  "/illustrations/",
  "/icons/",
  "/manifest.webmanifest",
  "/sw.js",
  "/icon",
  "/apple-icon",
  "/favicon",
];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATH_PREFIXES.some((p) => pathname === p || pathname.startsWith(p));
}

/** Only allow same-origin relative redirects after sign-in. */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/login")) return "/";
  return next;
}
