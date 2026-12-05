import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { asc } from "drizzle-orm";
import { demoSignIn } from "@/actions/auth-actions";
import { SupabaseLoginForm } from "@/components/supabase-login-form";
import { PeepAvatar } from "@/components/ui";
import { getDb } from "@/db";
import { appUsers, camps } from "@/db/schema";
import { getT } from "@/i18n/server";
import { getAuthMode, safeNextPath } from "@/lib/auth-config";
import { getCurrentUser, getUnprovisionedEmail } from "@/server/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = safeNextPath(typeof params.next === "string" ? params.next : "/");
  const error = typeof params.error === "string" ? params.error : null;
  const t = await getT();
  const mode = getAuthMode();

  if (await getCurrentUser()) redirect(next);

  let demoUsers: { id: string; fullName: string; email: string; role: "admin" | "camp_manager" | "maintenance"; campName: string | null }[] = [];
  let dbError = false;
  if (mode === "demo") {
    try {
      const users = await getDb().select().from(appUsers).orderBy(asc(appUsers.role), asc(appUsers.fullName));
      const campRows = await getDb().select({ id: camps.id, name: camps.name }).from(camps);
      demoUsers = users
        .filter((u) => u.isActive)
        .map((u) => ({ id: u.id, fullName: u.fullName, email: u.email, role: u.role, campName: campRows.find((c) => c.id === u.campId)?.name ?? null }));
    } catch {
      dbError = true;
    }
  }
  const unprovisioned = mode === "supabase" ? await getUnprovisionedEmail() : null;

  return (
    <>
      {/* Full-screen pixel-art landscape. Pixelated scaling keeps the pixels crisp. */}
      <div
        aria-hidden
        className="login-scene fixed inset-0 z-0 bg-cover bg-[center_bottom] bg-no-repeat"
        style={{ backgroundImage: "url(/login/landscape.webp)" }}
      />
      <div className="relative z-10 mx-auto grid min-h-[calc(100dvh-5.5rem)] max-w-5xl grid-cols-1 items-center gap-6 py-6 text-[#17171c] lg:grid-cols-2 lg:gap-10">
      <div className="glass-panel min-w-0 rounded-[28px] px-6 py-5 lg:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#9a3412]" dir="ltr">
          Camp-Man
        </p>
        <h1 className="mt-2 text-3xl font-extrabold leading-[1.05] tracking-tight lg:mt-3 lg:text-5xl">{t("login.headline")}</h1>
        <p className="mt-2 max-w-md text-sm font-medium text-[#17171c]/75 lg:mt-4 lg:text-lg">{t("login.subhead")}</p>
      </div>

      <div className="glass-panel min-w-0 rounded-[28px] p-5 sm:p-8">
        <h2 className="text-2xl font-extrabold tracking-tight">{t("login.title")}</h2>
        {error ? (
          <p role="alert" className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-rose-600/20">
            {t("login.error")}
          </p>
        ) : null}
        {unprovisioned ? (
          <p role="alert" className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-600/20">
            {t("login.noProfile", { email: unprovisioned })}
          </p>
        ) : null}

        {mode === "supabase" ? (
          <SupabaseLoginForm next={next} />
        ) : (
          <>
            <p className="mt-1 text-sm text-[#17171c]/70">{t("login.demoIntro")}</p>
            {dbError ? (
              <p className="mt-4 text-sm text-rose-700">{t("error.dbMissing")}</p>
            ) : demoUsers.length === 0 ? (
              <p className="mt-4 text-sm text-stone-600">{t("login.noUsers")}</p>
            ) : (
              <ul className="mt-5 space-y-2">
                {demoUsers.map((u) => (
                  <li key={u.id}>
                    <form action={demoSignIn}>
                      <input type="hidden" name="userId" value={u.id} />
                      <input type="hidden" name="next" value={next} />
                      <button
                        type="submit"
                        className="glass-row flex w-full items-center gap-3 rounded-2xl p-3 text-start transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ea580c]"
                      >
                        <PeepAvatar seed={u.email} size={42} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{u.fullName}</span>
                          <span className="block truncate text-xs text-[#17171c]/65">
                            {t(`role.${u.role}` as const)}
                            {u.campName ? ` · ${u.campName}` : ""}
                          </span>
                        </span>
                        <span className="text-sm font-semibold text-[#c2410c]">{t("login.continue")}</span>
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-5 text-xs text-[#17171c]/60">{t("login.demoNote")}</p>
          </>
        )}
      </div>
      </div>
    </>
  );
}
