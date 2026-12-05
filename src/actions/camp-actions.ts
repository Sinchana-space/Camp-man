"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getDb } from "@/db";
import type { ActionResult } from "@/lib/types";
import type {
  AssignWorkerInput,
  CreateRepairAlertInput,
  TransferOrCheckoutInput,
  UpdateBedStatusInput,
  UpdateRepairAlertStatusInput,
} from "@/lib/validation";
import { getCurrentUser } from "@/server/auth";
import { notifyAlert } from "@/server/notify";
import { createAlert, setAlertStatus } from "@/server/services/alerts";
import { assignWorker, setBedStatus, transferOrCheckout } from "@/server/services/placement";

const NOT_SIGNED_IN = { ok: false as const, error: "Your session has expired. Please sign in again." };

function revalidateAll(): void {
  revalidatePath("/", "layout");
}

/*
 * Thin wrappers: resolve the signed-in user, run the transactional service
 * (which validates with Zod and checks role permissions), then revalidate.
 * Business rules live in src/server/services and are covered by tests.
 */

export async function assignWorkerToBed(input: AssignWorkerInput): Promise<ActionResult<{ workerId: string; bedId: string }>> {
  const actor = await getCurrentUser();
  if (!actor) return NOT_SIGNED_IN;
  const result = await assignWorker(getDb(), actor, input);
  if (result.ok) revalidateAll();
  return result;
}

export async function transferOrCheckoutWorker(
  input: TransferOrCheckoutInput,
): Promise<ActionResult<{ workerId: string; bedId: string | null }>> {
  const actor = await getCurrentUser();
  if (!actor) return NOT_SIGNED_IN;
  const result = await transferOrCheckout(getDb(), actor, input);
  if (!result.ok) return result;
  revalidateAll();
  return { ok: true, data: { workerId: result.data?.workerId ?? "", bedId: result.data?.bedId ?? null } };
}

export async function updateBedStatus(input: UpdateBedStatusInput): Promise<ActionResult<{ bedId: string; status: string }>> {
  const actor = await getCurrentUser();
  if (!actor) return NOT_SIGNED_IN;
  const result = await setBedStatus(getDb(), actor, input);
  if (result.ok) revalidateAll();
  return result;
}

export async function createRepairAlert(input: CreateRepairAlertInput): Promise<ActionResult<{ alertId: string }>> {
  const actor = await getCurrentUser();
  if (!actor) return NOT_SIGNED_IN;
  const result = await createAlert(getDb(), actor, input);
  if (!result.ok || !result.data) return result.ok ? { ok: true } : result;

  const { alertId, priority } = result.data;
  if (priority === "critical") {
    // Send after the response so the form never waits on email/WhatsApp providers.
    after(async () => {
      try {
        await notifyAlert(getDb(), alertId, "critical_alert");
      } catch (error) {
        console.error("[notify] critical alert notification failed", error);
      }
    });
  }
  revalidateAll();
  return { ok: true, data: { alertId } };
}

export async function updateRepairAlertStatus(
  input: UpdateRepairAlertStatusInput,
): Promise<ActionResult<{ alertId: string; status: string }>> {
  const actor = await getCurrentUser();
  if (!actor) return NOT_SIGNED_IN;
  const result = await setAlertStatus(getDb(), actor, input);
  if (result.ok) revalidateAll();
  return result;
}
