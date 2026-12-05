import { and, eq, inArray, isNull } from "drizzle-orm";
import { beds, camps, rooms, workers, workerStays } from "@/db/schema";
import { BED_STATUS_LABEL } from "@/lib/constants";
import { can, type Actor } from "@/lib/permissions";
import type { ActionResult } from "@/lib/types";
import {
  assignWorkerSchema,
  firstIssue,
  transferOrCheckoutSchema,
  updateBedStatusSchema,
  type AssignWorkerInput,
  type TransferOrCheckoutInput,
  type UpdateBedStatusInput,
} from "@/lib/validation";
import type { AppDatabase, AppTransaction } from "../db-types";
import { writeAudit } from "./audit";
import { ActionError, PermissionError, toFailure } from "./errors";

type CampRow = typeof camps.$inferSelect;
type RoomRow = typeof rooms.$inferSelect;
type BedRow = typeof beds.$inferSelect;

/**
 * Locks the target bed and checks the camp -> room -> bed chain: the bed is in
 * that room and camp, the camp is active, the room is not under maintenance,
 * the bed is available and no worker already points at it.
 */
async function lockPlacementTarget(
  tx: AppTransaction,
  target: { campId: string; roomId: string; bedId: string },
): Promise<{ camp: CampRow; room: RoomRow; bed: BedRow }> {
  const [bed] = await tx.select().from(beds).where(eq(beds.id, target.bedId)).for("update");
  if (!bed) throw new ActionError("The selected bed no longer exists.");
  if (bed.roomId !== target.roomId || bed.campId !== target.campId) {
    throw new ActionError(`Bed ${bed.bedCode} does not belong to the selected room and camp.`);
  }
  const [room] = await tx.select().from(rooms).where(eq(rooms.id, target.roomId));
  if (!room || room.campId !== target.campId) throw new ActionError("The selected room does not belong to that camp.");
  if (room.status === "maintenance") throw new ActionError(`Room ${room.roomNumber} is under maintenance.`);

  const [camp] = await tx.select().from(camps).where(eq(camps.id, target.campId));
  if (!camp) throw new ActionError("The selected camp no longer exists.");
  if (camp.status !== "active") throw new ActionError(`${camp.name} is inactive and cannot take new residents.`);

  if (bed.status !== "available") {
    throw new ActionError(`Bed ${bed.bedCode} is ${BED_STATUS_LABEL[bed.status].toLowerCase()}, not available.`);
  }
  const [holder] = await tx
    .select({ fullName: workers.fullName })
    .from(workers)
    .where(eq(workers.currentBedId, bed.id));
  if (holder) throw new ActionError(`Bed ${bed.bedCode} is still linked to ${holder.fullName}.`);
  return { camp, room, bed };
}

async function occupyBed(tx: AppTransaction, bed: BedRow): Promise<void> {
  const taken = await tx
    .update(beds)
    .set({ status: "occupied" })
    .where(and(eq(beds.id, bed.id), eq(beds.status, "available")))
    .returning({ id: beds.id });
  if (taken.length !== 1) throw new ActionError(`Bed ${bed.bedCode} was just taken. Pick another bed.`);
}

async function closeOpenStay(tx: AppTransaction, workerId: string, at: Date, reason: "transferred" | "checked_out") {
  await tx
    .update(workerStays)
    .set({ checkOutAt: at, endReason: reason })
    .where(and(eq(workerStays.workerId, workerId), isNull(workerStays.checkOutAt)));
}

async function openStay(tx: AppTransaction, workerId: string, camp: CampRow, room: RoomRow, bed: BedRow, at: Date) {
  await tx.insert(workerStays).values({
    workerId,
    campId: camp.id,
    roomId: room.id,
    bedId: bed.id,
    roomNumber: room.roomNumber,
    bedCode: bed.bedCode,
    checkInAt: at,
  });
}

/* ------------------------------------------------------------------ */

export async function assignWorker(
  db: AppDatabase,
  actor: Actor,
  input: AssignWorkerInput,
): Promise<ActionResult<{ workerId: string; bedId: string }>> {
  const parsed = assignWorkerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { workerId, campId, roomId, bedId } = parsed.data;
  if (!can(actor, "workers.move", campId)) return { ok: false, error: new PermissionError().message };

  try {
    await db.transaction(async (tx) => {
      const [worker] = await tx.select().from(workers).where(eq(workers.id, workerId)).for("update");
      if (!worker) throw new ActionError("Worker not found.");
      if (worker.currentBedId) throw new ActionError(`${worker.fullName} already has a bed. Use Transfer to move them.`);

      const { camp, room, bed } = await lockPlacementTarget(tx, { campId, roomId, bedId });
      await occupyBed(tx, bed);
      const now = new Date();
      await tx
        .update(workers)
        .set({ currentCampId: camp.id, currentBedId: bed.id, status: "active", checkInAt: now, checkOutAt: null })
        .where(eq(workers.id, worker.id));
      await closeOpenStay(tx, worker.id, now, "checked_out"); // defensive: never two open stays
      await openStay(tx, worker.id, camp, room, bed, now);
      await writeAudit(tx, {
        campId: camp.id,
        actionType: "worker_assigned",
        summary: `${worker.fullName} (${worker.employeeCode}) checked in to room ${room.roomNumber}, bed ${bed.bedCode}.`,
        actor,
        workerId: worker.id,
      });
    });
    return { ok: true, data: { workerId, bedId } };
  } catch (error) {
    return toFailure(error);
  }
}

export async function transferOrCheckout(
  db: AppDatabase,
  actor: Actor,
  input: TransferOrCheckoutInput,
): Promise<ActionResult<{ workerId: string; bedId: string | null; campIds: string[] }>> {
  const parsed = transferOrCheckoutSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { workerId, action, targetCampId, targetRoomId, targetBedId } = parsed.data;

  try {
    const result = await db.transaction(async (tx) => {
      const [worker] = await tx.select().from(workers).where(eq(workers.id, workerId)).for("update");
      if (!worker) throw new ActionError("Worker not found.");

      const oldBed = worker.currentBedId
        ? ((await tx.select().from(beds).where(eq(beds.id, worker.currentBedId)).for("update"))[0] ?? null)
        : null;
      const oldCampId = worker.currentCampId ?? oldBed?.campId ?? null;
      if (!can(actor, "workers.move", oldCampId)) throw new PermissionError("You can only move workers out of your own camp.");
      const oldCamp = oldCampId ? ((await tx.select().from(camps).where(eq(camps.id, oldCampId)))[0] ?? null) : null;
      const who = `${worker.fullName} (${worker.employeeCode})`;
      const now = new Date();

      if (action === "checkout") {
        if (!oldCampId && !oldBed) throw new ActionError(`${worker.fullName} is not checked in to any camp.`);
        await tx
          .update(workers)
          .set({ currentCampId: null, currentBedId: null, status: "checked_out", checkOutAt: now })
          .where(eq(workers.id, worker.id));
        if (oldBed) await tx.update(beds).set({ status: "available" }).where(eq(beds.id, oldBed.id));
        await closeOpenStay(tx, worker.id, now, "checked_out");
        if (oldCampId) {
          await writeAudit(tx, {
            campId: oldCampId,
            actionType: "worker_checked_out",
            summary: `${who} checked out${oldBed ? ` and freed bed ${oldBed.bedCode}` : ""}.`,
            actor,
            workerId: worker.id,
          });
        }
        return { bedId: null, campIds: oldCampId ? [oldCampId] : [] };
      }

      if (!oldBed) throw new ActionError(`${worker.fullName} has no current bed. Use Assign instead.`);
      if (!targetCampId || !targetRoomId || !targetBedId) throw new ActionError("Choose a target camp, room and bed.");
      if (targetBedId === oldBed.id) throw new ActionError("The worker is already in that bed.");

      const target = await lockPlacementTarget(tx, { campId: targetCampId, roomId: targetRoomId, bedId: targetBedId });
      // Move the worker first so the unique current_bed_id never collides.
      await tx
        .update(workers)
        .set({ currentCampId: target.camp.id, currentBedId: target.bed.id, status: "active", checkInAt: now, checkOutAt: null })
        .where(eq(workers.id, worker.id));
      await tx.update(beds).set({ status: "available" }).where(eq(beds.id, oldBed.id));
      await occupyBed(tx, target.bed);
      await closeOpenStay(tx, worker.id, now, "transferred");
      await openStay(tx, worker.id, target.camp, target.room, target.bed, now);

      if (oldCampId === target.camp.id) {
        await writeAudit(tx, {
          campId: target.camp.id,
          actionType: "worker_transferred_in",
          summary: `${who} moved from bed ${oldBed.bedCode} to room ${target.room.roomNumber}, bed ${target.bed.bedCode}.`,
          actor,
          workerId: worker.id,
        });
      } else {
        if (oldCampId) {
          await writeAudit(tx, {
            campId: oldCampId,
            actionType: "worker_transferred_out",
            summary: `${who} transferred out of bed ${oldBed.bedCode} to ${target.camp.name}.`,
            actor,
            workerId: worker.id,
          });
        }
        await writeAudit(tx, {
          campId: target.camp.id,
          actionType: "worker_transferred_in",
          summary: `${who} transferred in from ${oldCamp?.name ?? "another camp"} to room ${target.room.roomNumber}, bed ${target.bed.bedCode}.`,
          actor,
          workerId: worker.id,
        });
      }
      return { bedId: target.bed.id, campIds: [oldCampId, target.camp.id].filter((v): v is string => Boolean(v)) };
    });
    return { ok: true, data: { workerId, ...result } };
  } catch (error) {
    return toFailure(error);
  }
}

export async function setBedStatus(
  db: AppDatabase,
  actor: Actor,
  input: UpdateBedStatusInput,
): Promise<ActionResult<{ bedId: string; status: string }>> {
  const parsed = updateBedStatusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { bedId, status, notes } = parsed.data;

  try {
    await db.transaction(async (tx) => {
      const [bed] = await tx.select().from(beds).where(eq(beds.id, bedId)).for("update");
      if (!bed) throw new ActionError("Bed not found.");
      if (!can(actor, "beds.status", bed.campId)) throw new PermissionError();

      const [holder] = await tx
        .select({ fullName: workers.fullName })
        .from(workers)
        .where(and(eq(workers.currentBedId, bed.id), inArray(workers.status, ["active", "on_leave"])));
      if (holder) {
        throw new ActionError(`Bed ${bed.bedCode} is occupied by ${holder.fullName}. Transfer or check them out before changing it.`);
      }
      await tx.update(beds).set({ status, notes }).where(eq(beds.id, bed.id));
      await writeAudit(tx, {
        campId: bed.campId,
        actionType: "bed_status_changed",
        summary: `Bed ${bed.bedCode}: ${BED_STATUS_LABEL[bed.status]} → ${BED_STATUS_LABEL[status]}${notes ? ` (${notes})` : ""}.`,
        actor,
      });
    });
    return { ok: true, data: { bedId, status } };
  } catch (error) {
    return toFailure(error);
  }
}
