import type {
  AlertCategory,
  AlertPriority,
  AlertStatus,
  BedStatus,
  CampStatus,
  RoomStatus,
  WorkerStatus,
} from "./constants";

/** Uniform return shape for every server action. */
export type ActionResult<T = undefined> =
  | { ok: true; data?: T; error?: undefined }
  | { ok: false; error: string; data?: undefined };

export type BedCounts = Record<BedStatus, number>;

export interface CampOption {
  id: string;
  name: string;
  code: string;
  timezone: string;
  status: CampStatus;
}

export interface CampSummary extends CampOption {
  location: string;
  capacityBeds: number;
  totalBeds: number;
  beds: BedCounts;
  activeWorkers: number;
  openAlerts: number;
  criticalAlerts: number;
}

export interface BedNode {
  id: string;
  bedCode: string;
  status: BedStatus;
}

export interface RoomNode {
  id: string;
  roomNumber: string;
  floor: number;
  status: RoomStatus;
  beds: BedNode[];
}

/** Camp -> Room -> Bed hierarchy used by every cascading picker. */
export interface CampTreeNode extends CampOption {
  rooms: RoomNode[];
}

export interface WorkerListItem {
  id: string;
  employeeCode: string;
  fullName: string;
  phone: string | null;
  department: string;
  role: string;
  status: WorkerStatus;
  currentCampId: string | null;
  currentCampName: string | null;
  currentCampTimezone: string | null;
  currentBedId: string | null;
  currentBedCode: string | null;
  currentRoomNumber: string | null;
  checkInAt: string | null;
  checkOutAt: string | null;
}

export interface BedOccupant {
  id: string;
  employeeCode: string;
  fullName: string;
  department: string;
  role: string;
  status: WorkerStatus;
  checkInAt: string | null;
}

export interface WorkspaceBed {
  id: string;
  bedCode: string;
  status: BedStatus;
  notes: string | null;
  openAlerts: number;
  occupant: BedOccupant | null;
}

export interface WorkspaceRoom {
  id: string;
  roomNumber: string;
  floor: number;
  roomType: string;
  maxBeds: number;
  status: RoomStatus;
  beds: WorkspaceBed[];
}

export interface AlertListItem {
  id: string;
  title: string;
  description: string;
  category: AlertCategory;
  priority: AlertPriority;
  status: AlertStatus;
  reportedBy: string;
  createdAt: string;
  resolvedAt: string | null;
  campId: string;
  campName: string;
  campCode: string;
  campTimezone: string;
  roomId: string | null;
  roomNumber: string | null;
  bedId: string | null;
  bedCode: string | null;
}

export interface AuditLogItem {
  id: string;
  actionType: string;
  summary: string;
  createdAt: string;
}

export interface AlertFilters {
  campId?: string;
  status?: AlertStatus | "unresolved";
  priority?: AlertPriority;
  category?: AlertCategory;
  q?: string;
}
