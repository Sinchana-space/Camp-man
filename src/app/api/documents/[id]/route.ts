import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { workerDocuments, workers } from "@/db/schema";
import { can } from "@/lib/permissions";
import { getCurrentUser } from "@/server/auth";
import { getFile } from "@/server/storage";

export const dynamic = "force-dynamic";

/** Streams a worker document to admins and the worker's camp manager only. */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  const actor = await getCurrentUser();
  if (!actor) return Response.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "Not found" }, { status: 404 });

  const [doc] = await getDb().select().from(workerDocuments).where(eq(workerDocuments.id, id));
  if (!doc) return Response.json({ error: "Not found" }, { status: 404 });
  const [worker] = await getDb().select({ campId: workers.currentCampId }).from(workers).where(eq(workers.id, doc.workerId));
  if (!can(actor, "documents.write") || (actor.role === "camp_manager" && worker?.campId && worker.campId !== actor.campId)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  const bytes = await getFile(doc.storagePath);
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": doc.mimeType,
      "Content-Disposition": `inline; filename="${doc.fileName.replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
