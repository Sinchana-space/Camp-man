import { eq } from "drizzle-orm";
import { beds, camps, repairAlerts, rooms } from "@/db/schema";
import { ALERT_STATUS_LABEL, type AlertPriority } from "@/lib/constants";
import { can, type Actor } from "@/lib/permissions";
import type { ActionResult } from "@/lib/types";
import {
  createRepairAlertSchema,
  firstIssue,
  updateRepairAlertStatusSchema,
  type CreateRepairAlertInput,
  type UpdateRepairAlertStatusInput,
} from "@/lib/validation";
import type { AppDatabase } from "../db-types";
import { writeAudit } from "./audit";
import { ActionError, PermissionError, toFailure } from "./errors";

export async function createAlert(
  db: AppDatabase,
  actor: Actor,
  input: CreateRepairAlertInput,
): Promise<ActionResult<{ alertId: string; priority: AlertPriority }>> {
  const parsed = createRepairAlertSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const data = parsed.data;
  if (!can(actor, "alerts.create", data.campId)) return { ok: false, error: new PermissionError().message };

  try {
    const alertId = await db.transaction(async (tx) => {
      const [camp] = await tx.select().from(camps).where(eq(camps.id, data.campId));
      if (!camp) throw new ActionError("Camp not found.");

      let roomId = data.roomId;
      let location = "camp-wide";
      if (data.bedId) {
        const [bed] = await tx.select().from(beds).where(eq(beds.id, data.bedId));
        if (!bed || bed.campId !== camp.id) throw new ActionError("That bed is not in the selected camp.");
        if (roomId && bed.roomId !== roomId) throw new ActionError("That bed is not in the selected room.");
        roomId = bed.roomId;
        location = `bed ${bed.bedCode}`;
      } else if (roomId) {
        const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId));
        if (!room || room.campId !== camp.id) throw new ActionError("That room is not in the selected camp.");
        location = `room ${room.roomNumber}`;
      }

      const [alert] = await tx
        .insert(repairAlerts)
        .values({
          campId: camp.id,
          roomId,
          bedId: data.bedId,
          title: data.title,
          description: data.description,
          category: data.category,
          priority: data.priority,
          status: "open",
          reportedBy: data.reportedBy,
        })
        .returning({ id: repairAlerts.id });
      if (!alert) throw new ActionError("Could not create the alert.");

      await writeAudit(tx, {
        campId: camp.id,
        actionType: "alert_created",
        summary: `${data.priority.toUpperCase()} ${data.category} alert "${data.title}" reported by ${data.reportedBy} (${location}).`,
        actor,
      });
      return alert.id;
    });
    return { ok: true, data: { alertId, priority: data.priority } };
  } catch (error) {
    return toFailure(error);
  }
}

export async function setAlertStatus(
  db: AppDatabase,
  actor: Actor,
  input: UpdateRepairAlertStatusInput,
): Promise<ActionResult<{ alertId: string; status: string }>> {
  const parsed = updateRepairAlertStatusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { alertId, status } = parsed.data;

  try {
    await db.transaction(async (tx) => {
      const [alert] = await tx.select().from(repairAlerts).where(eq(repairAlerts.id, alertId)).for("update");
      if (!alert) throw new ActionError("Alert not found.");
      if (!can(actor, "alerts.update", alert.campId)) throw new PermissionError();
      if (alert.status === status) return;
      await tx
        .update(repairAlerts)
        .set({ status, resolvedAt: status === "resolved" ? new Date() : null })
        .where(eq(repairAlerts.id, alert.id));
      await writeAudit(tx, {
        campId: alert.campId,
        actionType: "alert_status_changed",
        summary: `Alert "${alert.title}": ${ALERT_STATUS_LABEL[alert.status]} → ${ALERT_STATUS_LABEL[status]}.`,
        actor,
      });
    });
    return { ok: true, data: { alertId, status } };
  } catch (error) {
    return toFailure(error);
  }
}
