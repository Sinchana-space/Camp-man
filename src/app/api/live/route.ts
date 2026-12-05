import { count, max } from "drizzle-orm";
import { getDb } from "@/db";
import { campAuditLogs } from "@/db/schema";
import { getCurrentUser } from "@/server/auth";

export const dynamic = "force-dynamic";

/**
 * Cheap change token for the polling fallback of live updates. Every write in
 * Camp-Man appends to camp_audit_logs, so (count, latest timestamp) changes
 * whenever anything changes.
 */
export async function GET(): Promise<Response> {
  if (!(await getCurrentUser())) return Response.json({ error: "Not signed in" }, { status: 401 });
  const [row] = await getDb().select({ n: count(), latest: max(campAuditLogs.createdAt) }).from(campAuditLogs);
  const version = `${row?.n ?? 0}:${row?.latest ? new Date(row.latest).getTime() : 0}`;
  return Response.json({ version }, { headers: { "Cache-Control": "no-store" } });
}
