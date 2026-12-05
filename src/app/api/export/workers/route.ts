import { getWorkers } from "@/db/queries";
import { toCsv } from "@/lib/csv";
import { can } from "@/lib/permissions";
import { getCurrentUser } from "@/server/auth";

export const dynamic = "force-dynamic";

/** Worker list as CSV, in the same columns the importer accepts (plus placement). */
export async function GET(): Promise<Response> {
  const actor = await getCurrentUser();
  if (!actor) return Response.json({ error: "Not signed in" }, { status: 401 });
  if (!can(actor, "reports.export")) return Response.json({ error: "Forbidden" }, { status: 403 });
  const workers = await getWorkers();
  const csv = toCsv(
    ["employee_code", "full_name", "phone", "department", "role", "status", "camp", "bed"],
    workers.map((w) => [w.employeeCode, w.fullName, w.phone, w.department, w.role, w.status, w.currentCampName, w.currentBedCode]),
  );
  return new Response("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="camp-man-workers-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
