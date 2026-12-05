import "server-only";

import { and, asc, count, desc, eq, gte, ilike, isNull, lt, ne, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "./index";
import { appUsers, beds, camps, campAuditLogs, notificationLog, repairAlerts, rooms, workerDocuments, workers, workerStays } from "./schema";
import { BED_STATUSES, type AlertCategory, type AuditAction, type BedStatus } from "@/lib/constants";
import type {
  AlertFilters,
  AlertListItem,
  AuditLogItem,
  BedCounts,
  CampOption,
  CampSummary,
  CampTreeNode,
  WorkerListItem,
  WorkspaceRoom,
} from "@/lib/types";

const iso = (d: Date | null): string | null => (d ? d.toISOString() : null);

function emptyBedCounts(): BedCounts {
  return Object.fromEntries(BED_STATUSES.map((s) => [s, 0])) as BedCounts;
}

/* ------------------------------------------------------------------ */
/* Camps                                                               */
/* ------------------------------------------------------------------ */

export async function getCampOptions(): Promise<CampOption[]> {
  return getDb()
    .select({ id: camps.id, name: camps.name, code: camps.code, timezone: camps.timezone, status: camps.status })
    .from(camps)
    .orderBy(asc(camps.name));
}

export async function getCampSummaries(): Promise<CampSummary[]> {
  const db = getDb();
  const [campRows, bedRows, workerRows, alertRows] = await Promise.all([
    db.select().from(camps).orderBy(asc(camps.name)),
    db
      .select({ campId: beds.campId, status: beds.status, n: count() })
      .from(beds)
      .groupBy(beds.campId, beds.status),
    db
      .select({ campId: workers.currentCampId, n: count() })
      .from(workers)
      .where(and(eq(workers.status, "active"), sql`${workers.currentCampId} IS NOT NULL`))
      .groupBy(workers.currentCampId),
    db
      .select({
        campId: repairAlerts.campId,
        open: count(),
        critical: sql<number>`count(*) FILTER (WHERE ${repairAlerts.priority} = 'critical')`.mapWith(Number),
      })
      .from(repairAlerts)
      .where(ne(repairAlerts.status, "resolved"))
      .groupBy(repairAlerts.campId),
  ]);

  return campRows.map((camp) => {
    const counts = emptyBedCounts();
    for (const row of bedRows) if (row.campId === camp.id) counts[row.status as BedStatus] = row.n;
    const alerts = alertRows.find((a) => a.campId === camp.id);
    return {
      id: camp.id,
      name: camp.name,
      code: camp.code,
      timezone: camp.timezone,
      status: camp.status,
      location: camp.location,
      capacityBeds: camp.capacityBeds,
      totalBeds: Object.values(counts).reduce((a, b) => a + b, 0),
      beds: counts,
      activeWorkers: workerRows.find((w) => w.campId === camp.id)?.n ?? 0,
      openAlerts: alerts?.open ?? 0,
      criticalAlerts: alerts?.critical ?? 0,
    };
  });
}

export async function getCampById(campId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(campId)) return null;
  const [camp] = await getDb().select().from(camps).where(eq(camps.id, campId));
  return camp ?? null;
}

/** Camp -> Room -> Bed tree used by every cascading picker in the UI. */
export async function getCampTree(): Promise<CampTreeNode[]> {
  const db = getDb();
  const [campRows, roomRows, bedRows] = await Promise.all([
    db.select().from(camps).orderBy(asc(camps.name)),
    db.select().from(rooms).orderBy(asc(rooms.floor), asc(rooms.roomNumber)),
    db.select({ id: beds.id, roomId: beds.roomId, bedCode: beds.bedCode, status: beds.status }).from(beds).orderBy(asc(beds.bedCode)),
  ]);

  return campRows.map((camp) => ({
    id: camp.id,
    name: camp.name,
    code: camp.code,
    timezone: camp.timezone,
    status: camp.status,
    rooms: roomRows
      .filter((r) => r.campId === camp.id)
      .map((room) => ({
        id: room.id,
        roomNumber: room.roomNumber,
        floor: room.floor,
        status: room.status,
        beds: bedRows
          .filter((b) => b.roomId === room.id)
          .map((b) => ({ id: b.id, bedCode: b.bedCode, status: b.status })),
      })),
  }));
}

/* ------------------------------------------------------------------ */
/* Workers                                                             */
/* ------------------------------------------------------------------ */

export async function getWorkers(scope: { campId?: string } = {}): Promise<WorkerListItem[]> {
  const db = getDb();
  const where = scope.campId ? or(eq(workers.currentCampId, scope.campId), isNull(workers.currentBedId)) : undefined;

  const rows = await db
    .select({
      worker: workers,
      campName: camps.name,
      campTimezone: camps.timezone,
      bedCode: beds.bedCode,
      roomNumber: rooms.roomNumber,
    })
    .from(workers)
    .leftJoin(camps, eq(camps.id, workers.currentCampId))
    .leftJoin(beds, eq(beds.id, workers.currentBedId))
    .leftJoin(rooms, eq(rooms.id, beds.roomId))
    .where(where)
    .orderBy(asc(workers.fullName));

  return rows.map(({ worker, campName, campTimezone, bedCode, roomNumber }) => ({
    id: worker.id,
    employeeCode: worker.employeeCode,
    fullName: worker.fullName,
    phone: worker.phone,
    department: worker.department,
    role: worker.role,
    status: worker.status,
    currentCampId: worker.currentCampId,
    currentCampName: campName,
    currentCampTimezone: campTimezone,
    currentBedId: worker.currentBedId,
    currentBedCode: bedCode,
    currentRoomNumber: roomNumber,
    checkInAt: iso(worker.checkInAt),
    checkOutAt: iso(worker.checkOutAt),
  }));
}

/* ------------------------------------------------------------------ */
/* Camp workspace                                                      */
/* ------------------------------------------------------------------ */

export async function getCampRooms(campId: string): Promise<WorkspaceRoom[]> {
  const db = getDb();
  const [roomRows, bedRows, alertRows] = await Promise.all([
    db.select().from(rooms).where(eq(rooms.campId, campId)).orderBy(asc(rooms.floor), asc(rooms.roomNumber)),
    db
      .select({ bed: beds, occupant: workers })
      .from(beds)
      .leftJoin(workers, eq(workers.currentBedId, beds.id))
      .where(eq(beds.campId, campId))
      .orderBy(asc(beds.bedCode)),
    db
      .select({ bedId: repairAlerts.bedId, n: count() })
      .from(repairAlerts)
      .where(and(eq(repairAlerts.campId, campId), ne(repairAlerts.status, "resolved")))
      .groupBy(repairAlerts.bedId),
  ]);

  return roomRows.map((room) => ({
    id: room.id,
    roomNumber: room.roomNumber,
    floor: room.floor,
    roomType: room.roomType,
    maxBeds: room.maxBeds,
    status: room.status,
    beds: bedRows
      .filter(({ bed }) => bed.roomId === room.id)
      .map(({ bed, occupant }) => ({
        id: bed.id,
        bedCode: bed.bedCode,
        status: bed.status,
        notes: bed.notes,
        openAlerts: alertRows.find((a) => a.bedId === bed.id)?.n ?? 0,
        occupant: occupant
          ? {
              id: occupant.id,
              employeeCode: occupant.employeeCode,
              fullName: occupant.fullName,
              department: occupant.department,
              role: occupant.role,
              status: occupant.status,
              checkInAt: iso(occupant.checkInAt),
            }
          : null,
      })),
  }));
}

export async function getRecentAuditLogs(campId: string, limit = 8): Promise<AuditLogItem[]> {
  const rows = await getDb()
    .select()
    .from(campAuditLogs)
    .where(eq(campAuditLogs.campId, campId))
    .orderBy(desc(campAuditLogs.createdAt))
    .limit(limit);
  return rows.map((r) => ({ id: r.id, actionType: r.actionType, summary: r.summary, createdAt: r.createdAt.toISOString() }));
}

/* ------------------------------------------------------------------ */
/* Repair alerts                                                       */
/* ------------------------------------------------------------------ */

export async function getAlerts(filters: AlertFilters = {}, limit = 500): Promise<AlertListItem[]> {
  const conditions: SQL[] = [];
  if (filters.campId) conditions.push(eq(repairAlerts.campId, filters.campId));
  if (filters.status === "unresolved") conditions.push(ne(repairAlerts.status, "resolved"));
  else if (filters.status) conditions.push(eq(repairAlerts.status, filters.status));
  if (filters.priority) conditions.push(eq(repairAlerts.priority, filters.priority));
  if (filters.category) conditions.push(eq(repairAlerts.category, filters.category));
  const q = filters.q?.trim();
  if (q) {
    const pattern = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    const search = or(
      ilike(repairAlerts.title, pattern),
      ilike(repairAlerts.description, pattern),
      ilike(repairAlerts.reportedBy, pattern),
      ilike(camps.name, pattern),
      ilike(rooms.roomNumber, pattern),
      ilike(beds.bedCode, pattern),
    );
    if (search) conditions.push(search);
  }

  const rows = await getDb()
    .select({
      alert: repairAlerts,
      campName: camps.name,
      campCode: camps.code,
      campTimezone: camps.timezone,
      roomNumber: rooms.roomNumber,
      bedCode: beds.bedCode,
    })
    .from(repairAlerts)
    .innerJoin(camps, eq(camps.id, repairAlerts.campId))
    .leftJoin(rooms, eq(rooms.id, repairAlerts.roomId))
    .leftJoin(beds, eq(beds.id, repairAlerts.bedId))
    .where(conditions.length ? and(...conditions) : undefined)
    // Enum order is low < medium < high < critical, so DESC puts critical first.
    .orderBy(
      sql`CASE ${repairAlerts.status} WHEN 'resolved' THEN 1 ELSE 0 END`,
      desc(repairAlerts.priority),
      asc(repairAlerts.createdAt),
    )
    .limit(limit);

  return rows.map(({ alert, campName, campCode, campTimezone, roomNumber, bedCode }) => ({
    id: alert.id,
    title: alert.title,
    description: alert.description,
    category: alert.category,
    priority: alert.priority,
    status: alert.status,
    reportedBy: alert.reportedBy,
    createdAt: alert.createdAt.toISOString(),
    resolvedAt: iso(alert.resolvedAt),
    campId: alert.campId,
    campName,
    campCode,
    campTimezone,
    roomId: alert.roomId,
    roomNumber,
    bedId: alert.bedId,
    bedCode,
  }));
}

/* ------------------------------------------------------------------ */
/* Worker profiles                                                     */
/* ------------------------------------------------------------------ */

export async function getWorkerProfile(workerId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(workerId)) return null;
  const db = getDb();
  const [row] = await db
    .select({ worker: workers, campName: camps.name, campCode: camps.code, campTimezone: camps.timezone, bedCode: beds.bedCode, roomNumber: rooms.roomNumber })
    .from(workers)
    .leftJoin(camps, eq(camps.id, workers.currentCampId))
    .leftJoin(beds, eq(beds.id, workers.currentBedId))
    .leftJoin(rooms, eq(rooms.id, beds.roomId))
    .where(eq(workers.id, workerId));
  if (!row) return null;

  const [stayRows, documents, events] = await Promise.all([
    db
      .select({ stay: workerStays, campName: camps.name, campCode: camps.code, campTimezone: camps.timezone })
      .from(workerStays)
      .innerJoin(camps, eq(camps.id, workerStays.campId))
      .where(eq(workerStays.workerId, workerId))
      .orderBy(desc(workerStays.checkInAt)),
    db.select().from(workerDocuments).where(eq(workerDocuments.workerId, workerId)).orderBy(desc(workerDocuments.createdAt)),
    db
      .select({ log: campAuditLogs, campTimezone: camps.timezone, campCode: camps.code })
      .from(campAuditLogs)
      .innerJoin(camps, eq(camps.id, campAuditLogs.campId))
      .where(eq(campAuditLogs.workerId, workerId))
      .orderBy(desc(campAuditLogs.createdAt))
      .limit(50),
  ]);

  return {
    worker: {
      ...row.worker,
      checkInAt: iso(row.worker.checkInAt),
      checkOutAt: iso(row.worker.checkOutAt),
      campName: row.campName,
      campCode: row.campCode,
      campTimezone: row.campTimezone,
      bedCode: row.bedCode,
      roomNumber: row.roomNumber,
    },
    stays: stayRows.map(({ stay, campName, campCode, campTimezone }) => ({
      id: stay.id,
      campId: stay.campId,
      campName,
      campCode,
      campTimezone,
      roomNumber: stay.roomNumber,
      bedCode: stay.bedCode,
      checkInAt: stay.checkInAt.toISOString(),
      checkOutAt: iso(stay.checkOutAt),
      endReason: stay.endReason,
    })),
    documents: documents.map((d) => ({
      id: d.id,
      docType: d.docType,
      fileName: d.fileName,
      mimeType: d.mimeType,
      sizeBytes: d.sizeBytes,
      expiresOn: d.expiresOn,
      uploadedBy: d.uploadedBy,
      createdAt: d.createdAt.toISOString(),
    })),
    events: events.map(({ log, campTimezone, campCode }) => ({
      id: log.id,
      actionType: log.actionType,
      summary: log.summary,
      actor: log.actor,
      campCode,
      campTimezone,
      createdAt: log.createdAt.toISOString(),
    })),
  };
}
export type WorkerProfile = NonNullable<Awaited<ReturnType<typeof getWorkerProfile>>>;

/** Documents expiring within `days` (or already expired), for the profile list badges. */
export async function getExpiringDocumentCounts(days = 30): Promise<Map<string, number>> {
  const rows = await getDb()
    .select({ workerId: workerDocuments.workerId, n: count() })
    .from(workerDocuments)
    .where(sql`${workerDocuments.expiresOn} IS NOT NULL AND ${workerDocuments.expiresOn} <= (current_date + ${days}::int)`)
    .groupBy(workerDocuments.workerId);
  return new Map(rows.map((r) => [r.workerId, r.n]));
}

/* ------------------------------------------------------------------ */
/* Audit log                                                           */
/* ------------------------------------------------------------------ */

export interface AuditQuery {
  campId?: string;
  actionType?: AuditAction;
  from?: string; // yyyy-mm-dd
  to?: string;
  q?: string;
  page?: number;
}

export const AUDIT_PAGE_SIZE = 50;

export async function getAuditPage(query: AuditQuery) {
  const conditions: SQL[] = [];
  if (query.campId) conditions.push(eq(campAuditLogs.campId, query.campId));
  if (query.actionType) conditions.push(eq(campAuditLogs.actionType, query.actionType));
  if (query.from) conditions.push(gte(campAuditLogs.createdAt, new Date(`${query.from}T00:00:00Z`)));
  if (query.to) conditions.push(lt(campAuditLogs.createdAt, new Date(new Date(`${query.to}T00:00:00Z`).getTime() + 86_400_000)));
  const q = query.q?.trim();
  if (q) {
    const pattern = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    const search = or(ilike(campAuditLogs.summary, pattern), ilike(campAuditLogs.actor, pattern));
    if (search) conditions.push(search);
  }
  const where = conditions.length ? and(...conditions) : undefined;
  const page = Math.max(1, query.page ?? 1);
  const db = getDb();
  const [rows, [total]] = await Promise.all([
    db
      .select({ log: campAuditLogs, campName: camps.name, campCode: camps.code, campTimezone: camps.timezone })
      .from(campAuditLogs)
      .innerJoin(camps, eq(camps.id, campAuditLogs.campId))
      .where(where)
      .orderBy(desc(campAuditLogs.createdAt))
      .limit(AUDIT_PAGE_SIZE)
      .offset((page - 1) * AUDIT_PAGE_SIZE),
    db.select({ n: count() }).from(campAuditLogs).where(where),
  ]);
  return {
    page,
    total: total?.n ?? 0,
    pages: Math.max(1, Math.ceil((total?.n ?? 0) / AUDIT_PAGE_SIZE)),
    rows: rows.map(({ log, campName, campCode, campTimezone }) => ({
      id: log.id,
      campId: log.campId,
      campName,
      campCode,
      campTimezone,
      actionType: log.actionType,
      summary: log.summary,
      actor: log.actor,
      workerId: log.workerId,
      createdAt: log.createdAt.toISOString(),
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Analytics                                                           */
/* ------------------------------------------------------------------ */

export interface OccupancyPoint {
  day: string; // yyyy-mm-dd
  campId: string;
  occupied: number;
}

/** Beds occupied at the end of each day (UTC), per camp, from the stay history. */
export async function getOccupancySeries(days = 90): Promise<OccupancyPoint[]> {
  const rows = await getDb().execute<{ day: string; camp_id: string; occupied: number }>(sql`
    WITH days AS (
      SELECT generate_series(current_date - ${days - 1}::int, current_date, interval '1 day')::date AS day
    )
    SELECT to_char(d.day, 'YYYY-MM-DD') AS day, c.id AS camp_id,
      (SELECT count(*)::int FROM ${workerStays} s
        WHERE s.camp_id = c.id
          AND s.check_in_at < (d.day + 1)::timestamptz
          AND (s.check_out_at IS NULL OR s.check_out_at >= (d.day + 1)::timestamptz)) AS occupied
    FROM days d CROSS JOIN ${camps} c
    ORDER BY d.day, c.id
  `);
  return rowsOf<{ day: string; camp_id: string; occupied: number }>(rows).map((r) => ({ day: r.day, campId: r.camp_id, occupied: Number(r.occupied) }));
}

export interface RepairSpeedRow {
  key: string;
  resolved: number;
  avgHours: number;
  medianHours: number;
}

/** Average / median hours from report to resolution, grouped by category or camp. */
export async function getRepairSpeed(groupBy: "category" | "camp", days = 90): Promise<RepairSpeedRow[]> {
  const key = groupBy === "category" ? sql`${repairAlerts.category}::text` : sql`${repairAlerts.campId}::text`;
  const rows = await getDb().execute<{ key: string; resolved: number; avg_hours: number; median_hours: number }>(sql`
    SELECT ${key} AS key, count(*)::int AS resolved,
      round(avg(extract(epoch FROM (${repairAlerts.resolvedAt} - ${repairAlerts.createdAt})) / 3600)::numeric, 1)::float AS avg_hours,
      round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM (${repairAlerts.resolvedAt} - ${repairAlerts.createdAt})) / 3600))::numeric, 1)::float AS median_hours
    FROM ${repairAlerts}
    WHERE ${repairAlerts.resolvedAt} IS NOT NULL AND ${repairAlerts.createdAt} >= now() - make_interval(days => ${days}::int)
    GROUP BY 1
    ORDER BY median_hours DESC
  `);
  return rowsOf<{ key: string; resolved: number; avg_hours: number; median_hours: number }>(rows).map((r) => ({ key: r.key, resolved: Number(r.resolved), avgHours: Number(r.avg_hours), medianHours: Number(r.median_hours) }));
}

export interface AlertsByCampRow {
  campId: string;
  category: AlertCategory;
  n: number;
}

export async function getAlertsByCamp(days = 90): Promise<AlertsByCampRow[]> {
  const rows = await getDb()
    .select({ campId: repairAlerts.campId, category: repairAlerts.category, n: count() })
    .from(repairAlerts)
    .where(gte(repairAlerts.createdAt, new Date(Date.now() - days * 86_400_000)))
    .groupBy(repairAlerts.campId, repairAlerts.category);
  return rows;
}

/** postgres.js returns an array; PGlite returns `{ rows }`. */
function rowsOf<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  const maybe = (result as { rows?: unknown }).rows;
  return Array.isArray(maybe) ? (maybe as T[]) : [];
}

/* ------------------------------------------------------------------ */
/* Admin                                                               */
/* ------------------------------------------------------------------ */

export async function getAppUsers() {
  const rows = await getDb()
    .select({ user: appUsers, campName: camps.name })
    .from(appUsers)
    .leftJoin(camps, eq(camps.id, appUsers.campId))
    .orderBy(asc(appUsers.role), asc(appUsers.fullName));
  return rows.map(({ user, campName }) => ({ ...user, campName, createdAt: user.createdAt.toISOString() }));
}

export async function getNotificationLog(limit = 100) {
  const rows = await getDb()
    .select({ log: notificationLog, title: repairAlerts.title, campCode: camps.code })
    .from(notificationLog)
    .leftJoin(repairAlerts, eq(repairAlerts.id, notificationLog.alertId))
    .leftJoin(camps, eq(camps.id, repairAlerts.campId))
    .orderBy(desc(notificationLog.createdAt))
    .limit(limit);
  return rows.map(({ log, title, campCode }) => ({ ...log, title, campCode, createdAt: log.createdAt.toISOString() }));
}
