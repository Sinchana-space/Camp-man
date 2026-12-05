"use server";

import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { appUsers } from "@/db/schema";
import { DEMO_SESSION_COOKIE, getAuthMode, safeNextPath } from "@/lib/auth-config";
import { getSupabaseServerClient } from "@/server/auth";
import { createSessionToken } from "@/server/session-token";

/** Demo mode only: sign in as one of the seeded users. */
export async function demoSignIn(formData: FormData): Promise<void> {
  if (getAuthMode() !== "demo") redirect("/login?error=demo-disabled");
  const userId = String(formData.get("userId") ?? "");
  const next = safeNextPath(String(formData.get("next") ?? "/"));
  if (!/^[0-9a-f-]{36}$/i.test(userId)) redirect("/login?error=invalid");

  const [user] = await getDb().select().from(appUsers).where(eq(appUsers.id, userId));
  if (!user || !user.isActive) redirect("/login?error=invalid");

  const { token, maxAge } = createSessionToken(user.id);
  const store = await cookies();
  store.set(DEMO_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
  redirect(next);
}

export async function signOut(): Promise<void> {
  const store = await cookies();
  store.delete(DEMO_SESSION_COOKIE);
  if (getAuthMode() === "supabase") {
    const supabase = await getSupabaseServerClient();
    await supabase?.auth.signOut();
  }
  redirect("/login");
}
