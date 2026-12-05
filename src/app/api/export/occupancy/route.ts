import { type NextRequest } from "next/server";
import { getCampById } from "@/db/queries";
import { toCsv } from "@/lib/csv";
import { can } from "@/lib/permissions";
import { getCurrentUser } from "@/server/auth";
import { buildOccupancyPdf, buildOccupancyXlsx, loadOccupancyRows } from "@/server/reports";

export const dynamic = "force-dynamic";

/** GET /api/export/occupancy?format=xlsx|pdf|csv[&camp=<id>] */
export async function GET(request: NextRequest): Promise<Response> {
  const actor = await getCurrentUser();
  if (!actor) return Response.json({ error: "Not signed in" }, { status: 401 });
  if (!can(actor, "reports.export")) return Response.json({ error: "Forbidden" }, { status: 403 });

  const format = request.nextUrl.searchParams.get("format") ?? "xlsx";
  const campParam = request.nextUrl.searchParams.get("camp");
  const camp = campParam ? await getCampById(campParam) : null;
  if (campParam && !camp) return Response.json({ error: "Camp not found" }, { status: 404 });

  const rows = await loadOccupancyRows(camp?.id);
  const now = new Date();
  const stamp = now.toISOString().slice(0, 10);
  const base = `camp-man-occupancy-${camp ? camp.code : "all"}-${stamp}`;
  const headers = (type: string, ext: string) => ({
    "Content-Type": type,
    "Content-Disposition": `attachment; filename="${base}.${ext}"`,
    "Cache-Control": "no-store",
  });

  if (format === "pdf") {
    const bytes = await buildOccupancyPdf(rows, now, camp ? `Occupancy report: ${camp.code} ${camp.name}` : "Occupancy report: all camps");
    return new Response(Buffer.from(bytes), { headers: headers("application/pdf", "pdf") });
  }
  if (format === "csv") {
    const csv = toCsv(
      ["camp", "floor", "room", "bed", "status", "worker", "employee_code", "department", "check_in_local"],
      rows.map((r) => [r.campCode, r.floor, r.roomNumber, r.bedCode, r.status, r.workerName, r.employeeCode, r.department, r.checkIn]),
    );
    return new Response("﻿" + csv, { headers: headers("text/csv; charset=utf-8", "csv") });
  }
  const bytes = await buildOccupancyXlsx(rows, now);
  return new Response(Buffer.from(bytes), {
    headers: headers("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xlsx"),
  });
}
