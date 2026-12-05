import "server-only";

import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { beds, camps, rooms, workers } from "@/db/schema";
import { BED_STATUS_LABEL, BED_STATUSES, type BedStatus } from "@/lib/constants";
import { formatCampLocalTime } from "@/lib/time";

export interface OccupancyReportRow {
  campCode: string;
  campName: string;
  timezone: string;
  floor: number;
  roomNumber: string;
  bedCode: string;
  status: BedStatus;
  workerName: string;
  employeeCode: string;
  department: string;
  checkIn: string;
}

export async function loadOccupancyRows(campId?: string): Promise<OccupancyReportRow[]> {
  const rows = await getDb()
    .select({ camp: camps, room: rooms, bed: beds, worker: workers })
    .from(beds)
    .innerJoin(camps, eq(camps.id, beds.campId))
    .innerJoin(rooms, eq(rooms.id, beds.roomId))
    .leftJoin(workers, eq(workers.currentBedId, beds.id))
    .where(campId ? eq(beds.campId, campId) : undefined)
    .orderBy(asc(camps.code), asc(rooms.floor), asc(rooms.roomNumber), asc(beds.bedCode));
  return rows.map(({ camp, room, bed, worker }) => ({
    campCode: camp.code,
    campName: camp.name,
    timezone: camp.timezone,
    floor: room.floor,
    roomNumber: room.roomNumber,
    bedCode: bed.bedCode,
    status: bed.status,
    workerName: worker?.fullName ?? "",
    employeeCode: worker?.employeeCode ?? "",
    department: worker?.department ?? "",
    checkIn: worker?.checkInAt ? formatCampLocalTime(worker.checkInAt, camp.timezone) : "",
  }));
}

function summarise(rows: OccupancyReportRow[]) {
  const byCamp = new Map<string, { name: string; counts: Record<BedStatus, number>; total: number }>();
  for (const r of rows) {
    const entry = byCamp.get(r.campCode) ?? { name: r.campName, counts: { available: 0, occupied: 0, maintenance: 0, reserved: 0 }, total: 0 };
    entry.counts[r.status] += 1;
    entry.total += 1;
    byCamp.set(r.campCode, entry);
  }
  return [...byCamp.entries()].map(([code, v]) => ({
    code,
    name: v.name,
    total: v.total,
    ...v.counts,
    pct: v.total ? Math.round((v.counts.occupied / v.total) * 100) : 0,
  }));
}

export async function buildOccupancyXlsx(rows: OccupancyReportRow[], generatedAt: Date): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Camp-Man";
  wb.created = generatedAt;

  const summary = wb.addWorksheet("Summary");
  summary.columns = [
    { header: "Camp code", key: "code", width: 12 },
    { header: "Camp", key: "name", width: 28 },
    { header: "Total beds", key: "total", width: 12 },
    ...BED_STATUSES.map((s) => ({ header: BED_STATUS_LABEL[s], key: s, width: 13 })),
    { header: "Occupancy %", key: "pct", width: 13 },
  ];
  for (const s of summarise(rows)) summary.addRow(s);
  summary.getRow(1).font = { bold: true };
  summary.addRow([]);
  summary.addRow([`Generated ${generatedAt.toISOString()}`]);

  const sheet = wb.addWorksheet("Beds");
  sheet.columns = [
    { header: "Camp", key: "campCode", width: 10 },
    { header: "Floor", key: "floor", width: 7 },
    { header: "Room", key: "roomNumber", width: 8 },
    { header: "Bed", key: "bedCode", width: 10 },
    { header: "Status", key: "status", width: 13 },
    { header: "Worker", key: "workerName", width: 26 },
    { header: "Employee code", key: "employeeCode", width: 15 },
    { header: "Department", key: "department", width: 16 },
    { header: "Check-in (camp local)", key: "checkIn", width: 22 },
  ];
  for (const r of rows) sheet.addRow({ ...r, status: BED_STATUS_LABEL[r.status] });
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = { from: "A1", to: "I1" };

  const buffer = await wb.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}

/** PDF with standard fonts: Latin text only, so non-Latin names are transliterated to "?". */
function latin(text: string): string {
  return text.replace(/[^\x20-\x7E]/g, "?");
}

export async function buildOccupancyPdf(rows: OccupancyReportRow[], generatedAt: Date, title: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setCreator("Camp-Man");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const A4: [number, number] = [841.89, 595.28]; // landscape
  const margin = 36;
  let page = pdf.addPage(A4);
  let y = A4[1] - margin;

  const text = (s: string, x: number, size = 9, f: PDFFont = font, color = rgb(0.09, 0.09, 0.11)) =>
    page.drawText(latin(s), { x, y, size, font: f, color });
  const newPage = () => {
    page = pdf.addPage(A4);
    y = A4[1] - margin;
  };

  text(title, margin, 18, bold);
  y -= 16;
  text(`Generated ${generatedAt.toISOString().replace("T", " ").slice(0, 16)} UTC`, margin, 9, font, rgb(0.4, 0.4, 0.45));
  y -= 24;

  text("Summary", margin, 12, bold);
  y -= 16;
  const sumCols = [margin, margin + 70, margin + 260, margin + 330, margin + 400, margin + 470, margin + 560, margin + 640];
  ["Code", "Camp", "Beds", "Available", "Occupied", "Maintenance", "Reserved", "Occupancy"].forEach((h, i) => text(h, sumCols[i] ?? margin, 9, bold));
  y -= 13;
  for (const s of summarise(rows)) {
    [s.code, s.name, String(s.total), String(s.available), String(s.occupied), String(s.maintenance), String(s.reserved), `${s.pct}%`].forEach((v, i) =>
      text(v, sumCols[i] ?? margin),
    );
    y -= 13;
  }
  y -= 14;

  const cols = [margin, margin + 55, margin + 105, margin + 165, margin + 250, margin + 430, margin + 520, margin + 630];
  const header = () => {
    ["Camp", "Room", "Bed", "Status", "Worker", "Code", "Department", "Check-in (local)"].forEach((h, i) => text(h, cols[i] ?? margin, 9, bold));
    y -= 4;
    page.drawLine({ start: { x: margin, y }, end: { x: A4[0] - margin, y }, thickness: 0.5, color: rgb(0.8, 0.8, 0.8) });
    y -= 11;
  };
  text("Beds", margin, 12, bold);
  y -= 16;
  header();
  for (const r of rows) {
    if (y < margin + 12) {
      newPage();
      header();
    }
    [r.campCode, r.roomNumber, r.bedCode, BED_STATUS_LABEL[r.status], r.workerName.slice(0, 32), r.employeeCode, r.department.slice(0, 18), r.checkIn].forEach((v, i) =>
      text(v, cols[i] ?? margin, 8.5),
    );
    y -= 12;
  }
  pdf.getPages().forEach((p, i, all) =>
    p.drawText(`Camp-Man · page ${i + 1} of ${all.length}`, { x: margin, y: 18, size: 8, font, color: rgb(0.5, 0.5, 0.55) }),
  );
  return pdf.save();
}
