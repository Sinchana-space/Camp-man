"use client";

import { useState, useTransition, type FormEvent } from "react";
import { createAppUser, updateAppUser } from "@/actions/admin-actions";
import { useT } from "@/i18n/client";
import { USER_ROLES, type UserRole } from "@/lib/constants";
import type { CampOption } from "@/lib/types";
import { Field, FormError } from "./forms/fields";
import { useToast } from "./toaster";
import { Badge, PeepAvatar, Spinner } from "./ui";

export interface AdminUserRow {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  campId: string | null;
  campName: string | null;
  isActive: boolean;
  authUserId: string | null;
}

export function AdminUsers({ users, camps, selfId }: { users: AdminUserRow[]; camps: CampOption[]; selfId: string }) {
  const t = useT();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole>("camp_manager");

  function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = e.currentTarget;
    const data = new FormData(form);
    startTransition(async () => {
      const result = await createAppUser({
        email: String(data.get("email") ?? ""),
        fullName: String(data.get("fullName") ?? ""),
        role,
        campId: String(data.get("campId") ?? ""),
      });
      if (!result.ok) return setError(result.error);
      toast.success(t("users.created"));
      form.reset();
    });
  }

  function update(u: AdminUserRow, patch: Partial<Pick<AdminUserRow, "role" | "campId" | "isActive">>) {
    const next = { ...u, ...patch };
    startTransition(async () => {
      const result = await updateAppUser({ id: u.id, role: next.role, campId: next.role === "camp_manager" ? (next.campId ?? camps[0]?.id ?? "") : "", isActive: next.isActive });
      if (result.ok) toast.success(t("users.saved"));
      else toast.error(result.error);
    });
  }

  return (
    <div className="space-y-6">
      <form onSubmit={create} className="card grid gap-3 p-5 md:grid-cols-[1.2fr_1.2fr_1fr_1fr_auto] md:items-end">
        <Field label={t("login.email")}>
          <input name="email" type="email" required className="field" />
        </Field>
        <Field label={t("users.name")}>
          <input name="fullName" required minLength={2} className="field" />
        </Field>
        <Field label={t("users.role")}>
          <select className="field" value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
            {USER_ROLES.map((r) => (
              <option key={r} value={r}>
                {t(`role.${r}` as const)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("field.camp")}>
          <select name="campId" className="field" disabled={role !== "camp_manager"} required={role === "camp_manager"}>
            <option value="">—</option>
            {camps.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} · {c.name}
              </option>
            ))}
          </select>
        </Field>
        <button type="submit" className="btn-brand" disabled={pending}>
          {pending ? <Spinner /> : null}
          {t("users.add")}
        </button>
        <div className="md:col-span-5">
          <FormError message={error} />
          <p className="text-xs text-stone-500">{t("users.hint")}</p>
        </div>
      </form>

      <ul className="card divide-y divide-stone-100">
        {users.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center gap-3 p-4">
            <PeepAvatar seed={u.email} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">
                {u.fullName} {u.id === selfId ? <span className="text-xs font-normal text-stone-500">({t("users.you")})</span> : null}
              </p>
              <p className="truncate text-xs text-stone-500">{u.email}</p>
            </div>
            {u.authUserId ? <Badge className="bg-emerald-50 text-emerald-700 ring-emerald-600/20">{t("users.linked")}</Badge> : null}
            <select className="field w-40" value={u.role} disabled={pending} onChange={(e) => update(u, { role: e.target.value as UserRole })} aria-label={t("users.role")}>
              {USER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {t(`role.${r}` as const)}
                </option>
              ))}
            </select>
            <select
              className="field w-44"
              value={u.campId ?? ""}
              disabled={pending || u.role !== "camp_manager"}
              onChange={(e) => update(u, { campId: e.target.value })}
              aria-label={t("field.camp")}
            >
              <option value="">—</option>
              {camps.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                </option>
              ))}
            </select>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-600">
              <input type="checkbox" checked={u.isActive} disabled={pending} onChange={(e) => update(u, { isActive: e.target.checked })} className="size-4 accent-[#ea580c]" />
              {t("users.active")}
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
