"use server";

import { and, count, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { appUsers, camps } from "@/db/schema";
import { USER_ROLES } from "@/lib/constants";
import type { ActionResult } from "@/lib/types";
import { getCurrentUser } from "@/server/auth";
import { runOverdueCheck } from "@/server/notify";

const userSchema = z
  .object({
    email: z.email("Enter a valid email.").transform((e) => e.trim().toLowerCase()),
    fullName: z.string().trim().min(2, "Enter a name.").max(160),
    role: z.enum(USER_ROLES),
    campId: z
      .union([z.literal(""), z.uuid()])
      .nullish()
      .transform((v) => v || null),
  })
  .refine((v) => v.role !== "camp_manager" || v.campId, { message: "Camp managers need a camp.", path: ["campId"] });

async function requireAdmin() {
  const actor = await getCurrentUser();
  return actor?.role === "admin" ? actor : null;
}

export async function createAppUser(input: z.input<typeof userSchema>): Promise<ActionResult> {
  if (!(await requireAdmin())) return { ok: false, error: "Only admins can manage users." };
  const parsed = userSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  const db = getDb();
  if (parsed.data.campId) {
    const [camp] = await db.select({ id: camps.id }).from(camps).where(eq(camps.id, parsed.data.campId));
    if (!camp) return { ok: false, error: "Camp not found." };
  }
  const [created] = await db
    .insert(appUsers)
    .values({ ...parsed.data, campId: parsed.data.role === "camp_manager" ? parsed.data.campId : null })
    .onConflictDoNothing()
    .returning({ id: appUsers.id });
  if (!created) return { ok: false, error: "A user with that email already exists." };
  revalidatePath("/admin/users");
  return { ok: true };
}

const updateSchema = z.object({
  id: z.uuid(),
  role: z.enum(USER_ROLES),
  campId: z
    .union([z.literal(""), z.uuid()])
    .nullish()
    .transform((v) => v || null),
  isActive: z.boolean(),
});

export async function updateAppUser(input: z.input<typeof updateSchema>): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Only admins can manage users." };
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid input." };
  const { id, role, campId, isActive } = parsed.data;
  if (role === "camp_manager" && !campId) return { ok: false, error: "Camp managers need a camp." };
  const db = getDb();
  if (id === admin.userId && (role !== "admin" || !isActive)) {
    const [others] = await db
      .select({ n: count() })
      .from(appUsers)
      .where(and(eq(appUsers.role, "admin"), eq(appUsers.isActive, true), ne(appUsers.id, id)));
    if (!others?.n) return { ok: false, error: "You are the last active admin." };
  }
  await db
    .update(appUsers)
    .set({ role, campId: role === "camp_manager" ? campId : null, isActive })
    .where(eq(appUsers.id, id));
  revalidatePath("/admin/users");
  return { ok: true };
}

export async function runOverdueCheckNow(): Promise<ActionResult<{ overdue: number; sent: number; skipped: number; failed: number }>> {
  if (!(await requireAdmin())) return { ok: false, error: "Only admins can do this." };
  const result = await runOverdueCheck(getDb());
  revalidatePath("/admin/notifications");
  return { ok: true, data: result };
}
