import { z } from "zod";
import { ALERT_CATEGORIES, ALERT_PRIORITIES, ALERT_STATUSES, MANUAL_BED_STATUSES } from "./constants";

const id = (label: string) => z.uuid({ error: `${label} is missing or invalid.` });

/** Accepts "", null or undefined as "not provided"; otherwise must be a UUID. */
const optionalId = (label: string) =>
  z
    .union([z.literal(""), id(label)])
    .nullish()
    .transform((value) => (value ? value : null));

export const assignWorkerSchema = z.object({
  workerId: id("Worker"),
  campId: id("Camp"),
  roomId: id("Room"),
  bedId: id("Bed"),
});
export type AssignWorkerInput = z.input<typeof assignWorkerSchema>;

export const transferOrCheckoutSchema = z
  .object({
    workerId: id("Worker"),
    action: z.enum(["transfer", "checkout"]),
    targetCampId: optionalId("Target camp"),
    targetRoomId: optionalId("Target room"),
    targetBedId: optionalId("Target bed"),
  })
  .superRefine((value, ctx) => {
    if (value.action !== "transfer") return;
    if (!value.targetCampId) ctx.addIssue({ code: "custom", path: ["targetCampId"], message: "Choose a target camp." });
    if (!value.targetRoomId) ctx.addIssue({ code: "custom", path: ["targetRoomId"], message: "Choose a target room." });
    if (!value.targetBedId) ctx.addIssue({ code: "custom", path: ["targetBedId"], message: "Choose a target bed." });
  });
export type TransferOrCheckoutInput = z.input<typeof transferOrCheckoutSchema>;

export const updateBedStatusSchema = z.object({
  bedId: id("Bed"),
  status: z.enum(MANUAL_BED_STATUSES, { error: "Beds can only be set to available, maintenance or reserved." }),
  notes: z
    .string()
    .trim()
    .max(500, "Notes must be 500 characters or fewer.")
    .nullish()
    .transform((value) => (value ? value : null)),
});
export type UpdateBedStatusInput = z.input<typeof updateBedStatusSchema>;

export const createRepairAlertSchema = z.object({
  campId: id("Camp"),
  roomId: optionalId("Room"),
  bedId: optionalId("Bed"),
  title: z.string().trim().min(3, "Title must be at least 3 characters.").max(160, "Title is too long."),
  description: z.string().trim().max(2000, "Description is too long.").default(""),
  category: z.enum(ALERT_CATEGORIES),
  priority: z.enum(ALERT_PRIORITIES),
  reportedBy: z.string().trim().min(2, "Enter who reported this.").max(120, "Name is too long."),
});
export type CreateRepairAlertInput = z.input<typeof createRepairAlertSchema>;

export const updateRepairAlertStatusSchema = z.object({
  alertId: id("Alert"),
  status: z.enum(ALERT_STATUSES),
});
export type UpdateRepairAlertStatusInput = z.input<typeof updateRepairAlertStatusSchema>;

/** First human-readable message from a failed Zod parse. */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Invalid input.";
}
