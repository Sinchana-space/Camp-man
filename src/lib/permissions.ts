import type { UserRole } from "./constants";

/** Who is acting. Built from the signed-in user; services never trust client input for this. */
export interface Actor {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  /** Camp managers are limited to this camp. */
  campId: string | null;
}

export type Permission =
  | "workers.move" // assign, transfer, check out
  | "beds.status"
  | "alerts.create"
  | "alerts.update"
  | "documents.write"
  | "workers.import"
  | "reports.export"
  | "audit.view"
  | "analytics.view"
  | "notifications.view";

const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  admin: [
    "workers.move",
    "beds.status",
    "alerts.create",
    "alerts.update",
    "documents.write",
    "workers.import",
    "reports.export",
    "audit.view",
    "analytics.view",
    "notifications.view",
  ],
  camp_manager: [
    "workers.move",
    "beds.status",
    "alerts.create",
    "alerts.update",
    "documents.write",
    "workers.import",
    "reports.export",
    "audit.view",
    "analytics.view",
  ],
  maintenance: ["beds.status", "alerts.create", "alerts.update"],
};

/** Permissions that only apply inside a camp the actor manages. */
const CAMP_SCOPED: ReadonlySet<Permission> = new Set(["workers.move", "beds.status", "alerts.create", "alerts.update"]);

/**
 * Can `actor` do `permission`, optionally in `campId`?
 * Admins and maintenance staff work across all camps; camp managers only in their own camp.
 */
export function can(actor: Actor | null | undefined, permission: Permission, campId?: string | null): boolean {
  if (!actor) return false;
  if (!ROLE_PERMISSIONS[actor.role].includes(permission)) return false;
  if (actor.role === "camp_manager" && campId && CAMP_SCOPED.has(permission)) {
    return actor.campId === campId;
  }
  return true;
}

export function actorLabel(actor: Actor): string {
  return `${actor.name} (${actor.role})`;
}

export const ROLE_LABEL: Record<UserRole, string> = {
  admin: "Admin",
  camp_manager: "Camp manager",
  maintenance: "Maintenance",
};
