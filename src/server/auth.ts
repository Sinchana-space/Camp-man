import "server-only";

import { createServerClient } from "@supabase/ssr";
import { eq, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/db";
import { appUsers } from "@/db/schema";
import { DEMO_SESSION_COOKIE, getAuthMode } from "@/lib/auth-config";
import { can, type Actor, type Permission } from "@/lib/permissions";
import { verifySessionToken } from "./session-token";

type AppUserRow = typeof appUsers.$inferSelect;

function toActor(user: AppUserRow): Actor {
  return { userId: user.id, name: user.fullName, email: user.email, role: user.role, campId: user.campId };
}

export async function getSupabaseServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const store = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Called from a Server Component: the proxy refreshes the session cookies instead.
        }
      },
    },
  });
}

function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/** Finds (or for ADMIN_EMAILS, creates) the Camp-Man profile of a Supabase user. */
async function profileForSupabaseUser(authUserId: string, rawEmail: string | undefined): Promise<AppUserRow | null> {
  const db = getDb();
  const [byId] = await db.select().from(appUsers).where(eq(appUsers.authUserId, authUserId));
  if (byId) return byId;
  const email = rawEmail?.trim().toLowerCase();
  if (!email) return null;

  const [byEmail] = await db.select().from(appUsers).where(sql`lower(${appUsers.email}) = ${email}`);
  if (byEmail) {
    const [linked] = await db.update(appUsers).set({ authUserId }).where(eq(appUsers.id, byEmail.id)).returning();
    return linked ?? byEmail;
  }
  if (adminEmails().includes(email)) {
    const [created] = await db
      .insert(appUsers)
      .values({ authUserId, email, fullName: email.split("@")[0] ?? email, role: "admin" })
      .onConflictDoNothing()
      .returning();
    return created ?? null;
  }
  return null;
}

/** The signed-in Camp-Man user for this request, or null. Cached per request. */
export const getCurrentUser = cache(async (): Promise<Actor | null> => {
  try {
    if (getAuthMode() === "demo") {
      const store = await cookies();
      const userId = verifySessionToken(store.get(DEMO_SESSION_COOKIE)?.value);
      if (!userId) return null;
      const [user] = await getDb().select().from(appUsers).where(eq(appUsers.id, userId));
      return user && user.isActive ? toActor(user) : null;
    }
    const supabase = await getSupabaseServerClient();
    if (!supabase) return null;
    const { data } = await supabase.auth.getUser();
    if (!data.user) return null;
    const profile = await profileForSupabaseUser(data.user.id, data.user.email);
    return profile && profile.isActive ? toActor(profile) : null;
  } catch (error) {
    if (error instanceof Error && error.message.includes("DATABASE_URL")) throw error;
    console.error("[auth] could not resolve the current user", error);
    return null;
  }
});

/** Email of a Supabase user who signed in but has no Camp-Man profile yet. */
export async function getUnprovisionedEmail(): Promise<string | null> {
  if (getAuthMode() !== "supabase") return null;
  const supabase = await getSupabaseServerClient();
  const { data } = (await supabase?.auth.getUser()) ?? { data: { user: null } };
  if (!data.user) return null;
  return (await getCurrentUser()) ? null : (data.user.email ?? "unknown");
}

/** For pages: the current user, or a redirect to /login. */
export async function requireUser(nextPath = "/"): Promise<Actor> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return user;
}

export async function hasPermission(permission: Permission, campId?: string | null): Promise<boolean> {
  return can(await getCurrentUser(), permission, campId);
}
