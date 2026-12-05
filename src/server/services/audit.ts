import { campAuditLogs } from "@/db/schema";
import type { AuditAction } from "@/lib/constants";
import { actorLabel, type Actor } from "@/lib/permissions";
import type { AppTransaction } from "../db-types";

export async function writeAudit(
  tx: AppTransaction,
  entry: { campId: string; actionType: AuditAction; summary: string; actor: Actor | null; workerId?: string | null },
): Promise<void> {
  await tx.insert(campAuditLogs).values({
    campId: entry.campId,
    actionType: entry.actionType,
    summary: entry.summary,
    actor: entry.actor ? actorLabel(entry.actor) : "system",
    workerId: entry.workerId ?? null,
  });
}
