"use server";

import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { campAuditLogs, workerDocuments, workers } from "@/db/schema";
import { DOCUMENT_TYPES, WORKER_STATUSES } from "@/lib/constants";
import { parseCsv } from "@/lib/csv";
import { actorLabel, can } from "@/lib/permissions";
import type { ActionResult } from "@/lib/types";
import { getCurrentUser } from "@/server/auth";
import { deleteFile, putFile } from "@/server/storage";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** Checks the file's real signature, not just the browser-supplied type. */
function sniffType(bytes: Uint8Array): string | null {
  const b = (i: number) => bytes[i] ?? -1;
  if (b(0) === 0x25 && b(1) === 0x50 && b(2) === 0x44 && b(3) === 0x46) return "application/pdf";
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return "image/jpeg";
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47) return "image/png";
  if (b(0) === 0x52 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x46 && b(8) === 0x57 && b(9) === 0x45 && b(10) === 0x42 && b(11) === 0x50)
    return "image/webp";
  return null;
}

/** Audit entries need a camp: use the worker's current camp, else their latest stay's camp. */
async function auditCampFor(workerId: string): Promise<string | null> {
  const [w] = await getDb().select({ campId: workers.currentCampId }).from(workers).where(eq(workers.id, workerId));
  if (w?.campId) return w.campId;
  const [last] = await getDb()
    .select({ campId: campAuditLogs.campId })
    .from(campAuditLogs)
    .where(eq(campAuditLogs.workerId, workerId))
    .limit(1);
  return last?.campId ?? null;
}

const uploadSchema = z.object({
  workerId: z.uuid(),
  docType: z.enum(DOCUMENT_TYPES),
  expiresOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

export async function uploadWorkerDocument(formData: FormData): Promise<ActionResult<{ documentId: string }>> {
  const actor = await getCurrentUser();
  if (!actor) return { ok: false, error: "Please sign in again." };
  const parsed = uploadSchema.safeParse({
    workerId: formData.get("workerId"),
    docType: formData.get("docType"),
    expiresOn: formData.get("expiresOn") ?? undefined,
  });
  if (!parsed.success) return { ok: false, error: "Choose a document type and a valid expiry date." };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a file to upload." };
  if (file.size > MAX_BYTES) return { ok: false, error: "Files must be 5 MB or smaller." };

  const { workerId, docType, expiresOn } = parsed.data;
  const [worker] = await getDb().select().from(workers).where(eq(workers.id, workerId));
  if (!worker) return { ok: false, error: "Worker not found." };
  if (!can(actor, "documents.write", worker.currentCampId)) return { ok: false, error: "You don't have permission to do that." };

  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniffType(bytes);
  const ext = mime ? ALLOWED_TYPES[mime] : undefined;
  if (!mime || !ext) return { ok: false, error: "Only PDF, JPG, PNG or WebP files are allowed." };

  const storagePath = `${worker.id}/${randomUUID()}.${ext}`;
  const safeName = file.name.replace(/[^\w.\- ()]+/g, "_").slice(0, 200) || `document.${ext}`;
  try {
    await putFile(storagePath, bytes, mime);
    const [doc] = await getDb()
      .insert(workerDocuments)
      .values({ workerId, docType, fileName: safeName, storagePath, mimeType: mime, sizeBytes: bytes.length, expiresOn: expiresOn ?? null, uploadedBy: actorLabel(actor) })
      .returning({ id: workerDocuments.id });
    const campId = await auditCampFor(workerId);
    if (campId) {
      await getDb().insert(campAuditLogs).values({
        campId,
        actionType: "document_uploaded",
        summary: `${docType} document "${safeName}" uploaded for ${worker.fullName} (${worker.employeeCode}).`,
        actor: actorLabel(actor),
        workerId,
      });
    }
    revalidatePath(`/workers/${workerId}`);
    return { ok: true, data: { documentId: doc?.id ?? "" } };
  } catch (error) {
    console.error("[documents] upload failed", error);
    await deleteFile(storagePath).catch(() => undefined);
    return { ok: false, error: "Upload failed. Please try again." };
  }
}

export async function deleteWorkerDocument(documentId: string): Promise<ActionResult> {
  const actor = await getCurrentUser();
  if (!actor) return { ok: false, error: "Please sign in again." };
  if (!z.uuid().safeParse(documentId).success) return { ok: false, error: "Invalid document." };
  const db = getDb();
  const [doc] = await db.select().from(workerDocuments).where(eq(workerDocuments.id, documentId));
  if (!doc) return { ok: false, error: "Document not found." };
  const [worker] = await db.select().from(workers).where(eq(workers.id, doc.workerId));
  if (!can(actor, "documents.write", worker?.currentCampId)) return { ok: false, error: "You don't have permission to do that." };

  await db.delete(workerDocuments).where(eq(workerDocuments.id, doc.id));
  await deleteFile(doc.storagePath).catch((e: unknown) => console.error("[documents] delete file failed", e));
  const campId = await auditCampFor(doc.workerId);
  if (campId && worker) {
    await db.insert(campAuditLogs).values({
      campId,
      actionType: "document_deleted",
      summary: `${doc.docType} document "${doc.fileName}" removed from ${worker.fullName} (${worker.employeeCode}).`,
      actor: actorLabel(actor),
      workerId: worker.id,
    });
  }
  revalidatePath(`/workers/${doc.workerId}`);
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* CSV import                                                          */
/* ------------------------------------------------------------------ */

const importRowSchema = z.object({
  employee_code: z.string().trim().min(1, "employee_code is required").max(32),
  full_name: z.string().trim().min(2, "full_name is required").max(160),
  phone: z.string().trim().max(32).optional().transform((v) => v || null),
  department: z.string().trim().min(1, "department is required").max(80),
  role: z.string().trim().min(1, "role is required").max(80),
  status: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || "active")
    .pipe(z.enum(WORKER_STATUSES)),
});

export interface ImportReport {
  created: number;
  updated: number;
  errors: { line: number; message: string }[];
}

/**
 * Creates or updates workers from CSV (matched by employee_code). Placement is
 * never changed by an import: assign beds in the app so all bed rules apply.
 * Nothing is written if any row is invalid.
 */
export async function importWorkersCsv(csvText: string): Promise<ActionResult<ImportReport>> {
  const actor = await getCurrentUser();
  if (!actor) return { ok: false, error: "Please sign in again." };
  if (!can(actor, "workers.import")) return { ok: false, error: "You don't have permission to do that." };
  if (csvText.length > 2_000_000) return { ok: false, error: "The file is too large (2 MB max)." };

  const { headers, rows } = parseCsv(csvText);
  const required = ["employee_code", "full_name", "department", "role"];
  const missing = required.filter((h) => !headers.includes(h));
  if (missing.length) return { ok: false, error: `Missing column(s): ${missing.join(", ")}` };
  if (rows.length === 0) return { ok: false, error: "The file has no data rows." };
  if (rows.length > 5000) return { ok: false, error: "Import at most 5,000 rows at a time." };

  const report: ImportReport = { created: 0, updated: 0, errors: [] };
  const valid: z.output<typeof importRowSchema>[] = [];
  const seen = new Set<string>();
  rows.forEach((row, i) => {
    const line = i + 2;
    const parsed = importRowSchema.safeParse(row);
    if (!parsed.success) {
      report.errors.push({ line, message: parsed.error.issues.map((x) => `${x.path.join(".") || "row"}: ${x.message}`).join("; ") });
      return;
    }
    const key = parsed.data.employee_code.toUpperCase();
    if (seen.has(key)) {
      report.errors.push({ line, message: `Duplicate employee_code ${parsed.data.employee_code}` });
      return;
    }
    seen.add(key);
    valid.push(parsed.data);
  });
  if (report.errors.length) return { ok: true, data: report };

  const db = getDb();
  await db.transaction(async (tx) => {
    const existing = await tx
      .select({ id: workers.id, code: workers.employeeCode, currentBedId: workers.currentBedId })
      .from(workers)
      .where(inArray(workers.employeeCode, valid.map((v) => v.employee_code)));
    const byCode = new Map(existing.map((e) => [e.code, e]));
    for (const row of valid) {
      const found = byCode.get(row.employee_code);
      if (found) {
        // Don't let an import mark a bedded worker as checked out; that must go through check-out.
        const status = found.currentBedId && (row.status === "checked_out" || row.status === "transferred") ? undefined : row.status;
        await tx
          .update(workers)
          .set({ fullName: row.full_name, phone: row.phone, department: row.department, role: row.role, ...(status ? { status } : {}) })
          .where(eq(workers.id, found.id));
        report.updated += 1;
      } else {
        await tx.insert(workers).values({
          employeeCode: row.employee_code,
          fullName: row.full_name,
          phone: row.phone,
          department: row.department,
          role: row.role,
          status: row.status,
        });
        report.created += 1;
      }
    }
    // Imported workers have no camp yet; log against the importer's camp when they have one.
    if (actor.campId) {
      await tx.insert(campAuditLogs).values({
        campId: actor.campId,
        actionType: "workers_imported",
        summary: `CSV import: ${report.created} created, ${report.updated} updated.`,
        actor: actorLabel(actor),
      });
    }
  });
  revalidatePath("/", "layout");
  return { ok: true, data: report };
}
