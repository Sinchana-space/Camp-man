import type { Metadata } from "next";
import { AdminTabs } from "@/components/admin-tabs";
import { AdminUsers } from "@/components/admin-users";
import { Icon3d } from "@/components/ui";
import { getAppUsers, getCampOptions } from "@/db/queries";
import { getT } from "@/i18n/server";
import { getAuthMode } from "@/lib/auth-config";
import { requireUser } from "@/server/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Users" };

export default async function UsersPage() {
  const viewer = await requireUser("/admin/users");
  const t = await getT();
  if (viewer.role !== "admin") return <p className="card p-6 text-sm text-stone-600">{t("common.noPermission")}</p>;
  const [users, camps] = await Promise.all([getAppUsers(), getCampOptions()]);
  return (
    <div className="space-y-6">
      <section className="card flex flex-wrap items-center gap-4 p-6">
        <Icon3d name="key" size={56} />
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-extrabold tracking-tight">{t("users.title")}</h1>
          <p className="text-stone-600">{getAuthMode() === "supabase" ? t("users.subtitleSupabase") : t("users.subtitleDemo")}</p>
        </div>
        <AdminTabs active="users" t={t} />
      </section>
      <AdminUsers
        selfId={viewer.userId}
        camps={camps}
        users={users.map((u) => ({ id: u.id, email: u.email, fullName: u.fullName, role: u.role, campId: u.campId, campName: u.campName, isActive: u.isActive, authUserId: u.authUserId }))}
      />
    </div>
  );
}
