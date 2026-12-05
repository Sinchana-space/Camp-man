import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  ALERT_CATEGORIES,
  ALERT_PRIORITIES,
  ALERT_STATUSES,
  AUDIT_ACTIONS,
  BED_STATUSES,
  CAMP_STATUSES,
  DOCUMENT_TYPES,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_KINDS,
  NOTIFICATION_STATUSES,
  ROOM_STATUSES,
  STAY_END_REASONS,
  USER_ROLES,
  WORKER_STATUSES,
} from "../lib/constants";

export type {
  AlertCategory,
  AlertPriority,
  AlertStatus,
  AuditAction,
  BedStatus,
  CampStatus,
  DocumentType,
  RoomStatus,
  UserRole,
  WorkerStatus,
} from "../lib/constants";

/* ------------------------------------------------------------------ */
/* Enums                                                               */
/* ------------------------------------------------------------------ */

export const campStatusEnum = pgEnum("camp_status", CAMP_STATUSES);
export const roomStatusEnum = pgEnum("room_status", ROOM_STATUSES);
export const bedStatusEnum = pgEnum("bed_status", BED_STATUSES);
export const workerStatusEnum = pgEnum("worker_status", WORKER_STATUSES);
export const alertCategoryEnum = pgEnum("alert_category", ALERT_CATEGORIES);
export const alertPriorityEnum = pgEnum("alert_priority", ALERT_PRIORITIES);
export const alertStatusEnum = pgEnum("alert_status", ALERT_STATUSES);
export const auditActionEnum = pgEnum("audit_action", AUDIT_ACTIONS);
export const userRoleEnum = pgEnum("user_role", USER_ROLES);
export const stayEndReasonEnum = pgEnum("stay_end_reason", STAY_END_REASONS);
export const documentTypeEnum = pgEnum("document_type", DOCUMENT_TYPES);
export const notificationChannelEnum = pgEnum("notification_channel", NOTIFICATION_CHANNELS);
export const notificationKindEnum = pgEnum("notification_kind", NOTIFICATION_KINDS);
export const notificationStatusEnum = pgEnum("notification_status", NOTIFICATION_STATUSES);

/* ------------------------------------------------------------------ */
/* Tables                                                              */
/* ------------------------------------------------------------------ */

export const camps = pgTable(
  "camps",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 120 }).notNull(),
    code: varchar("code", { length: 24 }).notNull(),
    location: varchar("location", { length: 200 }).notNull(),
    timezone: varchar("timezone", { length: 64 }).notNull().default("UTC"),
    capacityBeds: integer("capacity_beds").notNull().default(0),
    status: campStatusEnum("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("camps_code_unique").on(t.code),
    index("camps_status_idx").on(t.status),
    check("camps_capacity_non_negative", sql`${t.capacityBeds} >= 0`),
  ],
);

export const rooms = pgTable(
  "rooms",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campId: uuid("camp_id")
      .notNull()
      .references(() => camps.id, { onDelete: "cascade" }),
    roomNumber: varchar("room_number", { length: 24 }).notNull(),
    floor: integer("floor").notNull().default(0),
    roomType: varchar("room_type", { length: 48 }).notNull(),
    maxBeds: integer("max_beds").notNull(),
    status: roomStatusEnum("status").notNull().default("active"),
  },
  (t) => [
    uniqueIndex("rooms_camp_room_number_unique").on(t.campId, t.roomNumber),
    index("rooms_camp_idx").on(t.campId),
    check("rooms_max_beds_positive", sql`${t.maxBeds} > 0`),
  ],
);

export const beds = pgTable(
  "beds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campId: uuid("camp_id")
      .notNull()
      .references(() => camps.id, { onDelete: "cascade" }),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    bedCode: varchar("bed_code", { length: 32 }).notNull(),
    status: bedStatusEnum("status").notNull().default("available"),
    notes: text("notes"),
  },
  (t) => [
    uniqueIndex("beds_camp_bed_code_unique").on(t.campId, t.bedCode),
    index("beds_room_idx").on(t.roomId),
    index("beds_camp_status_idx").on(t.campId, t.status),
  ],
);

export const workers = pgTable(
  "workers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    employeeCode: varchar("employee_code", { length: 32 }).notNull(),
    fullName: varchar("full_name", { length: 160 }).notNull(),
    phone: varchar("phone", { length: 32 }),
    department: varchar("department", { length: 80 }).notNull(),
    role: varchar("role", { length: 80 }).notNull(),
    currentCampId: uuid("current_camp_id").references(() => camps.id, { onDelete: "set null" }),
    // Unique: Postgres allows many NULLs, but no two workers can ever point at the same bed.
    currentBedId: uuid("current_bed_id").references(() => beds.id, { onDelete: "set null" }),
    checkInAt: timestamp("check_in_at", { withTimezone: true }),
    checkOutAt: timestamp("check_out_at", { withTimezone: true }),
    status: workerStatusEnum("status").notNull().default("active"),
  },
  (t) => [
    uniqueIndex("workers_employee_code_unique").on(t.employeeCode),
    uniqueIndex("workers_current_bed_unique").on(t.currentBedId),
    index("workers_current_camp_idx").on(t.currentCampId),
    index("workers_status_idx").on(t.status),
    check(
      "workers_bed_requires_camp",
      sql`${t.currentBedId} IS NULL OR ${t.currentCampId} IS NOT NULL`,
    ),
  ],
);

export const repairAlerts = pgTable(
  "repair_alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campId: uuid("camp_id")
      .notNull()
      .references(() => camps.id, { onDelete: "cascade" }),
    roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
    bedId: uuid("bed_id").references(() => beds.id, { onDelete: "set null" }),
    title: varchar("title", { length: 160 }).notNull(),
    description: text("description").notNull().default(""),
    category: alertCategoryEnum("category").notNull().default("other"),
    priority: alertPriorityEnum("priority").notNull().default("medium"),
    status: alertStatusEnum("status").notNull().default("open"),
    reportedBy: varchar("reported_by", { length: 120 }).notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("repair_alerts_camp_status_idx").on(t.campId, t.status),
    index("repair_alerts_priority_idx").on(t.priority),
    index("repair_alerts_created_at_idx").on(t.createdAt),
  ],
);

export const campAuditLogs = pgTable(
  "camp_audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campId: uuid("camp_id")
      .notNull()
      .references(() => camps.id, { onDelete: "cascade" }),
    actionType: auditActionEnum("action_type").notNull(),
    summary: text("summary").notNull(),
    /** Display name + role of whoever did it, e.g. "Priya Nair (camp_manager)". */
    actor: varchar("actor", { length: 200 }),
    workerId: uuid("worker_id").references(() => workers.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("camp_audit_logs_camp_created_idx").on(t.campId, t.createdAt),
    index("camp_audit_logs_created_idx").on(t.createdAt),
    index("camp_audit_logs_worker_idx").on(t.workerId),
  ],
);

/** People who can sign in. Linked to Supabase Auth users by email / auth id. */
export const appUsers = pgTable(
  "app_users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    authUserId: uuid("auth_user_id"),
    email: varchar("email", { length: 254 }).notNull(),
    fullName: varchar("full_name", { length: 160 }).notNull(),
    role: userRoleEnum("role").notNull(),
    /** Camp managers are scoped to one camp. */
    campId: uuid("camp_id").references(() => camps.id, { onDelete: "set null" }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("app_users_email_unique").on(t.email),
    uniqueIndex("app_users_auth_user_unique").on(t.authUserId),
  ],
);

/** One row per bed a worker has slept in: the check-in / transfer / check-out history. */
export const workerStays = pgTable(
  "worker_stays",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workerId: uuid("worker_id")
      .notNull()
      .references(() => workers.id, { onDelete: "cascade" }),
    campId: uuid("camp_id")
      .notNull()
      .references(() => camps.id, { onDelete: "cascade" }),
    roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
    bedId: uuid("bed_id").references(() => beds.id, { onDelete: "set null" }),
    roomNumber: varchar("room_number", { length: 24 }),
    bedCode: varchar("bed_code", { length: 32 }),
    checkInAt: timestamp("check_in_at", { withTimezone: true }).notNull(),
    checkOutAt: timestamp("check_out_at", { withTimezone: true }),
    endReason: stayEndReasonEnum("end_reason"),
  },
  (t) => [
    index("worker_stays_worker_idx").on(t.workerId, t.checkInAt),
    index("worker_stays_camp_period_idx").on(t.campId, t.checkInAt, t.checkOutAt),
    uniqueIndex("worker_stays_one_open_per_worker").on(t.workerId).where(sql`${t.checkOutAt} IS NULL`),
    check("worker_stays_period_valid", sql`${t.checkOutAt} IS NULL OR ${t.checkOutAt} >= ${t.checkInAt}`),
  ],
);

export const workerDocuments = pgTable(
  "worker_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workerId: uuid("worker_id")
      .notNull()
      .references(() => workers.id, { onDelete: "cascade" }),
    docType: documentTypeEnum("doc_type").notNull(),
    fileName: varchar("file_name", { length: 255 }).notNull(),
    storagePath: varchar("storage_path", { length: 500 }).notNull(),
    mimeType: varchar("mime_type", { length: 100 }).notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    expiresOn: date("expires_on", { mode: "string" }),
    uploadedBy: varchar("uploaded_by", { length: 200 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("worker_documents_worker_idx").on(t.workerId), index("worker_documents_expiry_idx").on(t.expiresOn)],
);

/** Every notification attempt; the unique index stops duplicate sends. */
export const notificationLog = pgTable(
  "notification_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    alertId: uuid("alert_id").references(() => repairAlerts.id, { onDelete: "cascade" }),
    kind: notificationKindEnum("kind").notNull(),
    channel: notificationChannelEnum("channel").notNull(),
    recipient: varchar("recipient", { length: 254 }).notNull(),
    status: notificationStatusEnum("status").notNull(),
    message: text("message").notNull(),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("notification_log_dedupe").on(t.alertId, t.kind, t.channel),
    index("notification_log_created_idx").on(t.createdAt),
  ],
);

/* ------------------------------------------------------------------ */
/* Relations                                                           */
/* ------------------------------------------------------------------ */

export const campsRelations = relations(camps, ({ many }) => ({
  rooms: many(rooms),
  stays: many(workerStays),
  users: many(appUsers),
  beds: many(beds),
  workers: many(workers),
  repairAlerts: many(repairAlerts),
  auditLogs: many(campAuditLogs),
}));

export const roomsRelations = relations(rooms, ({ one, many }) => ({
  camp: one(camps, { fields: [rooms.campId], references: [camps.id] }),
  beds: many(beds),
  repairAlerts: many(repairAlerts),
}));

export const bedsRelations = relations(beds, ({ one, many }) => ({
  camp: one(camps, { fields: [beds.campId], references: [camps.id] }),
  room: one(rooms, { fields: [beds.roomId], references: [rooms.id] }),
  occupant: one(workers, { fields: [beds.id], references: [workers.currentBedId] }),
  repairAlerts: many(repairAlerts),
}));

export const workersRelations = relations(workers, ({ one, many }) => ({
  currentCamp: one(camps, { fields: [workers.currentCampId], references: [camps.id] }),
  currentBed: one(beds, { fields: [workers.currentBedId], references: [beds.id] }),
  stays: many(workerStays),
  documents: many(workerDocuments),
}));

export const workerStaysRelations = relations(workerStays, ({ one }) => ({
  worker: one(workers, { fields: [workerStays.workerId], references: [workers.id] }),
  camp: one(camps, { fields: [workerStays.campId], references: [camps.id] }),
  room: one(rooms, { fields: [workerStays.roomId], references: [rooms.id] }),
  bed: one(beds, { fields: [workerStays.bedId], references: [beds.id] }),
}));

export const workerDocumentsRelations = relations(workerDocuments, ({ one }) => ({
  worker: one(workers, { fields: [workerDocuments.workerId], references: [workers.id] }),
}));

export const appUsersRelations = relations(appUsers, ({ one }) => ({
  camp: one(camps, { fields: [appUsers.campId], references: [camps.id] }),
}));

export const notificationLogRelations = relations(notificationLog, ({ one }) => ({
  alert: one(repairAlerts, { fields: [notificationLog.alertId], references: [repairAlerts.id] }),
}));

export const repairAlertsRelations = relations(repairAlerts, ({ one }) => ({
  camp: one(camps, { fields: [repairAlerts.campId], references: [camps.id] }),
  room: one(rooms, { fields: [repairAlerts.roomId], references: [rooms.id] }),
  bed: one(beds, { fields: [repairAlerts.bedId], references: [beds.id] }),
}));

export const campAuditLogsRelations = relations(campAuditLogs, ({ one }) => ({
  camp: one(camps, { fields: [campAuditLogs.campId], references: [camps.id] }),
  worker: one(workers, { fields: [campAuditLogs.workerId], references: [workers.id] }),
}));

/* ------------------------------------------------------------------ */
/* Inferred types                                                      */
/* ------------------------------------------------------------------ */

export type Camp = typeof camps.$inferSelect;
export type NewCamp = typeof camps.$inferInsert;
export type Room = typeof rooms.$inferSelect;
export type NewRoom = typeof rooms.$inferInsert;
export type Bed = typeof beds.$inferSelect;
export type NewBed = typeof beds.$inferInsert;
export type Worker = typeof workers.$inferSelect;
export type NewWorker = typeof workers.$inferInsert;
export type RepairAlert = typeof repairAlerts.$inferSelect;
export type NewRepairAlert = typeof repairAlerts.$inferInsert;
export type CampAuditLog = typeof campAuditLogs.$inferSelect;
export type NewCampAuditLog = typeof campAuditLogs.$inferInsert;

export type AppUser = typeof appUsers.$inferSelect;
export type WorkerStay = typeof workerStays.$inferSelect;
export type WorkerDocument = typeof workerDocuments.$inferSelect;
export type NotificationLogEntry = typeof notificationLog.$inferSelect;
