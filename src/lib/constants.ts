/**
 * Domain constants shared by the database schema, server actions and client UI.
 * Kept free of any server-only imports so client components can use them.
 */

export const CAMP_STATUSES = ["active", "inactive"] as const;
export const ROOM_STATUSES = ["active", "maintenance"] as const;
export const BED_STATUSES = ["available", "occupied", "maintenance", "reserved"] as const;
export const MANUAL_BED_STATUSES = ["available", "maintenance", "reserved"] as const;
export const WORKER_STATUSES = ["active", "on_leave", "transferred", "checked_out"] as const;
export const ALERT_CATEGORIES = ["plumbing", "electrical", "hvac", "furniture", "other"] as const;
export const ALERT_PRIORITIES = ["low", "medium", "high", "critical"] as const;
export const ALERT_STATUSES = ["open", "in_progress", "resolved"] as const;
export const AUDIT_ACTIONS = [
  "worker_assigned",
  "worker_transferred_out",
  "worker_transferred_in",
  "worker_checked_out",
  "bed_status_changed",
  "alert_created",
  "alert_status_changed",
  "document_uploaded",
  "document_deleted",
  "workers_imported",
] as const;

export const USER_ROLES = ["admin", "camp_manager", "maintenance"] as const;
export const STAY_END_REASONS = ["transferred", "checked_out"] as const;
export const DOCUMENT_TYPES = ["passport", "visa", "national_id", "work_permit", "medical", "other"] as const;
export const NOTIFICATION_CHANNELS = ["email", "whatsapp", "console"] as const;
export const NOTIFICATION_KINDS = ["critical_alert", "overdue_alert"] as const;
export const NOTIFICATION_STATUSES = ["sent", "failed", "skipped"] as const;

/** Hours an unresolved alert may stay open before it counts as overdue. */
export const ALERT_SLA_HOURS = { critical: 4, high: 24, medium: 72, low: 168 } as const;

export type CampStatus = (typeof CAMP_STATUSES)[number];
export type RoomStatus = (typeof ROOM_STATUSES)[number];
export type BedStatus = (typeof BED_STATUSES)[number];
export type ManualBedStatus = (typeof MANUAL_BED_STATUSES)[number];
export type WorkerStatus = (typeof WORKER_STATUSES)[number];
export type AlertCategory = (typeof ALERT_CATEGORIES)[number];
export type AlertPriority = (typeof ALERT_PRIORITIES)[number];
export type AlertStatus = (typeof ALERT_STATUSES)[number];
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
export type UserRole = (typeof USER_ROLES)[number];
export type StayEndReason = (typeof STAY_END_REASONS)[number];
export type DocumentType = (typeof DOCUMENT_TYPES)[number];
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

/** Higher number = more urgent. Used for priority-sorted feeds. */
export const PRIORITY_RANK: Record<AlertPriority, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export const BED_STATUS_LABEL: Record<BedStatus, string> = {
  available: "Available",
  occupied: "Occupied",
  maintenance: "Maintenance",
  reserved: "Reserved",
};

export const WORKER_STATUS_LABEL: Record<WorkerStatus, string> = {
  active: "Active",
  on_leave: "On leave",
  transferred: "Transferred",
  checked_out: "Checked out",
};

export const ALERT_STATUS_LABEL: Record<AlertStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  resolved: "Resolved",
};

export const ALERT_CATEGORY_LABEL: Record<AlertCategory, string> = {
  plumbing: "Plumbing",
  electrical: "Electrical",
  hvac: "HVAC",
  furniture: "Furniture",
  other: "Other",
};

export const ALERT_PRIORITY_LABEL: Record<AlertPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

export function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (values as readonly string[]).includes(value);
}
