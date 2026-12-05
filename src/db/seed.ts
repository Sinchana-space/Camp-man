/**
 * Seeds Camp-Man with realistic demo data.
 *
 *   npm run db:seed
 *
 * Wipes every Camp-Man table first, so only run it against a dev database.
 */
import "dotenv/config";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import type { AlertCategory, AlertPriority, AlertStatus, BedStatus, WorkerStatus } from "../lib/constants";
import * as schema from "./schema";

const { camps, rooms, beds, workers, repairAlerts, campAuditLogs, appUsers, workerStays, workerDocuments, notificationLog } = schema;

const SEED_ACTOR = "Seed script";
/** Days of history generated for analytics. */
const HISTORY_DAYS = 150;

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is not set. Copy .env.example to .env first.");
  process.exit(1);
}

const client = postgres(databaseUrl, { prepare: false, max: 1 });
const db = drizzle(client, { schema });

/* ------------------------------------------------------------------ */
/* Deterministic pseudo-random helpers so every seed run is identical  */
/* ------------------------------------------------------------------ */

let rngState = 20261205;
function rand(): number {
  rngState = (rngState * 1664525 + 1013904223) % 4294967296;
  return rngState / 4294967296;
}
function pick<T>(items: readonly T[]): T {
  const item = items[Math.floor(rand() * items.length)];
  if (item === undefined) throw new Error("pick() called with an empty list");
  return item;
}
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const now = Date.now();
const daysAgo = (d: number, extraHours = 0) => new Date(now - d * DAY - extraHours * HOUR);

/* ------------------------------------------------------------------ */
/* Static reference data                                               */
/* ------------------------------------------------------------------ */

interface CampSeed {
  name: string;
  code: string;
  location: string;
  timezone: string;
  floors: number;
  roomsPerFloor: number;
}

const CAMP_SEEDS: CampSeed[] = [
  { name: "Harbor Point Camp", code: "TYO-01", location: "Koto, Tokyo, Japan", timezone: "Asia/Tokyo", floors: 2, roomsPerFloor: 4 },
  { name: "Riverside Labour Camp", code: "CCU-02", location: "Rajarhat, Kolkata, India", timezone: "Asia/Kolkata", floors: 3, roomsPerFloor: 3 },
  { name: "Desert Ridge Camp", code: "DXB-03", location: "Jebel Ali, Dubai, UAE", timezone: "Asia/Dubai", floors: 2, roomsPerFloor: 4 },
];

const ROOM_TYPES = [
  { type: "Standard 4-bed", beds: 4 },
  { type: "Standard 4-bed", beds: 4 },
  { type: "Dorm 6-bed", beds: 6 },
  { type: "Supervisor 2-bed", beds: 2 },
] as const;

const FIRST_NAMES = [
  "Arjun", "Ravi", "Mohammed", "Kenji", "Hiroshi", "Suresh", "Imran", "Takeshi", "Anil", "Joseph",
  "Rahul", "Yusuf", "Daisuke", "Pradeep", "Bilal", "Sanjay", "Haruto", "Faisal", "Vikram", "Rohan",
  "Abdul", "Kaito", "Manoj", "Tariq", "Deepak", "Sota", "Ajay", "Omar", "Ramesh", "Yuki",
  "Nikhil", "Khalid", "Ren", "Ganesh", "Ali", "Shota", "Prakash", "Hamza", "Kiran", "Riku",
];
const LAST_NAMES = [
  "Sharma", "Nair", "Khan", "Tanaka", "Sato", "Das", "Rahman", "Yamamoto", "Kumar", "Thomas",
  "Banerjee", "Al Mansoori", "Suzuki", "Pillai", "Hussain", "Iyer", "Watanabe", "Qureshi", "Menon", "Ito",
];
const DEPARTMENTS = [
  { department: "Civil Works", roles: ["Mason", "Carpenter", "Steel Fixer", "Site Supervisor"] },
  { department: "MEP", roles: ["Electrician", "Plumber", "HVAC Technician", "Foreman"] },
  { department: "Logistics", roles: ["Driver", "Storekeeper", "Forklift Operator"] },
  { department: "Facilities", roles: ["Cleaner", "Cook", "Camp Boss"] },
  { department: "HSE", roles: ["Safety Officer", "First Aider"] },
] as const;

const PHONE_PREFIX: Record<string, string> = {
  "Asia/Tokyo": "+81 90",
  "Asia/Kolkata": "+91 98",
  "Asia/Dubai": "+971 50",
};

/* ------------------------------------------------------------------ */
/* Seed                                                                */
/* ------------------------------------------------------------------ */

async function main(): Promise<void> {
  console.log("Seeding Camp-Man…");

  await db.transaction(async (tx) => {
    await tx.execute(
      sql`TRUNCATE TABLE ${notificationLog}, ${workerDocuments}, ${workerStays}, ${appUsers}, ${campAuditLogs}, ${repairAlerts}, ${workers}, ${beds}, ${rooms}, ${camps} RESTART IDENTITY CASCADE`,
    );

    let workerSeq = 1001;
    let formerSeq = 5001;
    let nameIndex = 0;
    /** Unique "First Last" for the first 800 people. */
    const nextName = (): string => {
      const i = nameIndex;
      nameIndex += 1;
      const first = FIRST_NAMES[i % FIRST_NAMES.length] ?? "Worker";
      const last = LAST_NAMES[(i + Math.floor(i / FIRST_NAMES.length)) % LAST_NAMES.length] ?? "Doe";
      return `${first} ${last}`;
    };
    const campIds: { id: string; code: string; name: string }[] = [];

    for (const [campIndex, seed] of CAMP_SEEDS.entries()) {
      // Rooms ----------------------------------------------------------
      const roomRows: (typeof rooms.$inferInsert)[] = [];
      for (let floor = 1; floor <= seed.floors; floor += 1) {
        for (let n = 1; n <= seed.roomsPerFloor; n += 1) {
          const kind = ROOM_TYPES[(floor + n) % ROOM_TYPES.length] ?? ROOM_TYPES[0];
          roomRows.push({
            campId: "", // filled below
            roomNumber: `${floor}${String(n).padStart(2, "0")}`,
            floor,
            roomType: kind.type,
            maxBeds: kind.beds,
            status: "active",
          });
        }
      }
      // One room per camp is under maintenance to make the UI interesting.
      const maintenanceRoomIndex = campIndex + 2;

      const capacity = roomRows.reduce((sum, r) => sum + r.maxBeds, 0);
      const [camp] = await tx
        .insert(camps)
        .values({
          name: seed.name,
          code: seed.code,
          location: seed.location,
          timezone: seed.timezone,
          capacityBeds: capacity,
          status: "active",
          createdAt: daysAgo(180 - campIndex * 30),
        })
        .returning();
      if (!camp) throw new Error(`Failed to insert camp ${seed.code}`);
      campIds.push({ id: camp.id, code: camp.code, name: camp.name });

      const insertedRooms = await tx
        .insert(rooms)
        .values(
          roomRows.map((r, i) => ({
            ...r,
            campId: camp.id,
            status: i === maintenanceRoomIndex ? ("maintenance" as const) : ("active" as const),
          })),
        )
        .returning();

      // Beds -----------------------------------------------------------
      const bedRows: (typeof beds.$inferInsert)[] = [];
      for (const room of insertedRooms) {
        for (let b = 0; b < room.maxBeds; b += 1) {
          const letter = String.fromCharCode(65 + b);
          let status: BedStatus = "available";
          let notes: string | null = null;
          if (room.status === "maintenance") {
            status = "maintenance";
            notes = "Room closed for repainting and pest control.";
          } else if (rand() < 0.08) {
            status = "maintenance";
            notes = pick(["Broken bed frame slat", "Mattress replacement pending", "Water damage under bunk"]);
          } else if (rand() < 0.07) {
            status = "reserved";
            notes = pick(["Held for incoming crew next week", "Reserved for visiting supervisor"]);
          }
          bedRows.push({
            campId: camp.id,
            roomId: room.id,
            bedCode: `${room.roomNumber}-${letter}`,
            status,
            notes,
          });
        }
      }
      const insertedBeds = await tx.insert(beds).values(bedRows).returning();

      // Workers: fill ~65% of the available beds ------------------------
      const assignable = insertedBeds.filter((b) => b.status === "available");
      const toFill = assignable.filter(() => rand() < 0.8);
      const occupiedBedIds: string[] = [];
      const auditRows: (typeof campAuditLogs.$inferInsert)[] = [];
      /** Earliest moment each bed is already taken (by its current resident). */
      const bedHistoryEnd = new Map<string, number>();

      for (const bed of toFill) {
        const dept = pick(DEPARTMENTS);
        const status: WorkerStatus = rand() < 0.1 ? "on_leave" : "active";
        const checkInAt = daysAgo(Math.floor(rand() * 120) + 1, Math.floor(rand() * 20));
        const room = insertedRooms.find((r) => r.id === bed.roomId);
        const [worker] = await tx.insert(workers).values({
          employeeCode: `EMP-${workerSeq}`,
          fullName: nextName(),
          phone: `${PHONE_PREFIX[seed.timezone] ?? "+00"} ${String(1000 + Math.floor(rand() * 8999))} ${String(1000 + Math.floor(rand() * 8999))}`,
          department: dept.department,
          role: pick(dept.roles),
          currentCampId: camp.id,
          currentBedId: bed.id,
          checkInAt,
          status,
        }).returning({ id: workers.id, fullName: workers.fullName });
        if (!worker) throw new Error("Failed to insert worker");
        await tx.insert(workerStays).values({
          workerId: worker.id,
          campId: camp.id,
          roomId: bed.roomId,
          bedId: bed.id,
          roomNumber: room?.roomNumber ?? null,
          bedCode: bed.bedCode,
          checkInAt,
        });
        auditRows.push({
          campId: camp.id,
          workerId: worker.id,
          actionType: "worker_assigned",
          summary: `${worker.fullName} (EMP-${workerSeq}) assigned to bed ${bed.bedCode}.`,
          actor: SEED_ACTOR,
          createdAt: checkInAt,
        });
        bedHistoryEnd.set(bed.id, checkInAt.getTime());
        occupiedBedIds.push(bed.id);
        workerSeq += 1;
      }
      if (occupiedBedIds.length > 0) {
        await tx
          .update(beds)
          .set({ status: "occupied" })
          .where(sql`${beds.id} IN (${sql.join(occupiedBedIds.map((id) => sql`${id}::uuid`), sql`, `)})`);
      }

      // Past residents: closed stays on each bed, never overlapping ------------
      const historyStart = Math.max(now - HISTORY_DAYS * DAY, (camp.createdAt as Date).getTime());
      interface Slot { bedId: string; roomId: string; roomNumber: string | null; bedCode: string; start: number; end: number }
      const slots: Slot[] = [];
      for (const bed of insertedBeds) {
        const room = insertedRooms.find((r) => r.id === bed.roomId);
        // Beds out of service today stopped taking residents a while ago.
        let cursor = bedHistoryEnd.get(bed.id) ?? now - (bed.status === "available" ? 3 + rand() * 25 : 10 + rand() * 20) * DAY;
        for (let k = 0; k < 3; k += 1) {
          const end = cursor - (4 + rand() * 30) * DAY;
          const start = end - (20 + rand() * 50) * DAY;
          if (start < historyStart) break;
          slots.push({ bedId: bed.id, roomId: bed.roomId, roomNumber: room?.roomNumber ?? null, bedCode: bed.bedCode, start, end });
          cursor = start;
        }
      }
      // Hand slots to people in time order; some people move between beds.
      slots.sort((a, b) => a.start - b.start);
      const people: { slots: Slot[] }[] = [];
      for (const slot of slots) {
        const mover = people.find((p) => {
          const last = p.slots[p.slots.length - 1];
          return last !== undefined && last.end <= slot.start && slot.start - last.end < 5 * DAY;
        });
        if (mover && rand() < 0.7) mover.slots.push(slot);
        else people.push({ slots: [slot] });
      }
      const pastStays: (typeof workerStays.$inferInsert)[] = [];
      for (const person of people) {
        const first = person.slots[0];
        const last = person.slots[person.slots.length - 1];
        if (!first || !last) continue;
        const dept = pick(DEPARTMENTS);
        const leftByTransfer = rand() < 0.2;
        const [former] = await tx
          .insert(workers)
          .values({
            employeeCode: `EMP-${formerSeq}`,
            fullName: nextName(),
            phone: `${PHONE_PREFIX[seed.timezone] ?? "+00"} ${String(1000 + Math.floor(rand() * 8999))} ${String(1000 + Math.floor(rand() * 8999))}`,
            department: dept.department,
            role: pick(dept.roles),
            currentCampId: null,
            currentBedId: null,
            checkInAt: new Date(last.start),
            checkOutAt: new Date(last.end),
            status: leftByTransfer ? "transferred" : "checked_out",
          })
          .returning({ id: workers.id, fullName: workers.fullName });
        if (!former) throw new Error("Failed to insert former worker");
        formerSeq += 1;
        person.slots.forEach((slot, i) => {
          const isLast = i === person.slots.length - 1;
          const endReason = !isLast || leftByTransfer ? "transferred" : "checked_out";
          const next = person.slots[i + 1];
          pastStays.push({
            workerId: former.id,
            campId: camp.id,
            roomId: slot.roomId,
            bedId: slot.bedId,
            roomNumber: slot.roomNumber,
            bedCode: slot.bedCode,
            checkInAt: new Date(slot.start),
            checkOutAt: new Date(slot.end),
            endReason,
          });
          auditRows.push(
            {
              campId: camp.id,
              workerId: former.id,
              actionType: i === 0 ? "worker_assigned" : "worker_transferred_in",
              summary: i === 0 ? `${former.fullName} assigned to bed ${slot.bedCode}.` : `${former.fullName} moved into bed ${slot.bedCode}.`,
              actor: SEED_ACTOR,
              createdAt: new Date(slot.start),
            },
            {
              campId: camp.id,
              workerId: former.id,
              actionType: endReason === "transferred" ? "worker_transferred_out" : "worker_checked_out",
              summary: next
                ? `${former.fullName} moved from bed ${slot.bedCode} to ${next.bedCode}.`
                : endReason === "transferred"
                  ? `${former.fullName} transferred out of bed ${slot.bedCode} to another site.`
                  : `${former.fullName} checked out of bed ${slot.bedCode}.`,
              actor: SEED_ACTOR,
              createdAt: new Date(slot.end),
            },
          );
        });
      }
      if (pastStays.length > 0) await tx.insert(workerStays).values(pastStays);
      if (auditRows.length > 0) await tx.insert(campAuditLogs).values(auditRows);

      // Audit trail for the camp's history
      await tx.insert(campAuditLogs).values([
        {
          campId: camp.id,
          actionType: "bed_status_changed",
          summary: `Seeded ${insertedBeds.length} beds across ${insertedRooms.length} rooms.`,
          actor: SEED_ACTOR,
          createdAt: daysAgo(2),
        },
        {
          campId: camp.id,
          actionType: "worker_assigned",
          summary: `Seeded ${occupiedBedIds.length} resident workers.`,
          actor: SEED_ACTOR,
          createdAt: daysAgo(1),
        },
      ]);

      // Repair alerts ---------------------------------------------------
      const alertTemplates: {
        title: string;
        description: string;
        category: AlertCategory;
        priority: AlertPriority;
        status: AlertStatus;
        ageHours: number;
        reportedBy: string;
        target: "room" | "bed" | "camp";
      }[] = [
        {
          title: "Main water line leak near shower block",
          description: "Continuous leak from the overhead pipe; floor is flooding and the corridor is slippery.",
          category: "plumbing",
          priority: "critical",
          status: "open",
          ageHours: 3 + campIndex,
          reportedBy: "Night Camp Boss",
          target: "room",
        },
        {
          title: "AC unit not cooling",
          description: "Split AC running but blowing warm air. Residents report room temperature above 32°C.",
          category: "hvac",
          priority: campIndex === 2 ? "critical" : "high",
          status: "in_progress",
          ageHours: 20,
          reportedBy: "Room Captain",
          target: "room",
        },
        {
          title: "Sparking power socket by bunk",
          description: "Socket sparks when chargers are plugged in. Isolated the circuit breaker temporarily.",
          category: "electrical",
          priority: "high",
          status: "open",
          ageHours: 7,
          reportedBy: "Safety Officer",
          target: "bed",
        },
        {
          title: "Broken locker door hinge",
          description: "Locker door hanging off one hinge; resident cannot lock personal items.",
          category: "furniture",
          priority: "low",
          status: "open",
          ageHours: 50,
          reportedBy: "Resident",
          target: "bed",
        },
        {
          title: "Corridor lights flickering",
          description: "Two tube lights on the first floor corridor flicker constantly at night.",
          category: "electrical",
          priority: "medium",
          status: "resolved",
          ageHours: 96,
          reportedBy: "Security Guard",
          target: "camp",
        },
        {
          title: "Pest sighting in pantry",
          description: "Cockroaches seen in the shared pantry area. Requesting pest control visit.",
          category: "other",
          priority: "medium",
          status: "open",
          ageHours: 30,
          reportedBy: "Kitchen Supervisor",
          target: "camp",
        },
      ];

      const activeRooms = insertedRooms.filter((r) => r.status === "active");
      await tx.insert(repairAlerts).values(
        alertTemplates.map((t, i) => {
          const room = activeRooms[(i + campIndex) % Math.max(activeRooms.length, 1)];
          const bedInRoom = room ? insertedBeds.find((b) => b.roomId === room.id) : undefined;
          const createdAt = new Date(now - t.ageHours * HOUR);
          return {
            campId: camp.id,
            roomId: t.target === "camp" ? null : (room?.id ?? null),
            bedId: t.target === "bed" ? (bedInRoom?.id ?? null) : null,
            title: t.title,
            description: t.description,
            category: t.category,
            priority: t.priority,
            status: t.status,
            reportedBy: t.reportedBy,
            createdAt,
            resolvedAt: t.status === "resolved" ? new Date(createdAt.getTime() + 18 * HOUR) : null,
          };
        }),
      );
      await tx.insert(campAuditLogs).values({
        campId: camp.id,
        actionType: "alert_created",
        summary: `Seeded ${alertTemplates.length} repair alerts.`,
        actor: SEED_ACTOR,
      });

      // Resolved alerts from the past months, for repair-speed analytics ----
      const HISTORY_TITLES: Record<AlertCategory, string[]> = {
        plumbing: ["Blocked drain in washroom", "Dripping tap", "Toilet cistern not filling", "Low water pressure"],
        electrical: ["Light fitting not working", "Tripping breaker", "Loose wall socket", "Exhaust fan dead"],
        hvac: ["AC leaking water", "AC remote missing", "Noisy AC compressor", "Weak airflow"],
        furniture: ["Wobbly bunk ladder", "Wardrobe door off track", "Broken chair", "Torn mattress"],
        other: ["Pest control request", "Window latch broken", "Laundry machine fault", "Wi-Fi router down"],
      };
      const RESOLVE_HOURS: Record<AlertPriority, [number, number]> = {
        critical: [1.5, 8],
        high: [5, 30],
        medium: [12, 80],
        low: [24, 200],
      };
      const historyCount = 22 + campIndex * 4;
      const pastAlerts: (typeof repairAlerts.$inferInsert)[] = [];
      for (let i = 0; i < historyCount; i += 1) {
        const category = pick(["plumbing", "plumbing", "electrical", "electrical", "hvac", "hvac", "furniture", "other"] as const);
        const priority = pick(["low", "medium", "medium", "high", "high", "critical"] as const);
        const room = pick(activeRooms);
        const createdAt = new Date(historyStart + rand() * (now - 5 * DAY - historyStart));
        const [lo, hi] = RESOLVE_HOURS[priority];
        // Camps differ in speed so the comparison chart has something to show.
        const speed = [1, 1.6, 0.8][campIndex] ?? 1;
        pastAlerts.push({
          campId: camp.id,
          roomId: room.id,
          bedId: null,
          title: pick(HISTORY_TITLES[category]),
          description: "Logged by the night shift and handed to maintenance.",
          category,
          priority,
          status: "resolved",
          reportedBy: pick(["Camp Boss", "Room Captain", "Security Guard", "Resident"]),
          createdAt,
          resolvedAt: new Date(createdAt.getTime() + (lo + rand() * (hi - lo)) * speed * HOUR),
        });
      }
      await tx.insert(repairAlerts).values(pastAlerts);

      console.log(
        `  ${seed.code} ${seed.name}: ${insertedRooms.length} rooms, ${insertedBeds.length} beds, ${occupiedBedIds.length} residents`,
      );
    }

    // Unassigned / historical workers ---------------------------------------
    const unassigned: { status: WorkerStatus; count: number }[] = [
      { status: "active", count: 7 }, // new hires waiting for a bed
      { status: "on_leave", count: 2 },
      { status: "transferred", count: 2 },
      { status: "checked_out", count: 3 },
    ];
    for (const group of unassigned) {
      for (let i = 0; i < group.count; i += 1) {
        const dept = pick(DEPARTMENTS);
        const historical = group.status === "checked_out" || group.status === "transferred";
        await tx.insert(workers).values({
          employeeCode: `EMP-${workerSeq}`,
          fullName: nextName(),
          phone: `+91 99 ${String(1000 + Math.floor(rand() * 8999))} ${String(1000 + Math.floor(rand() * 8999))}`,
          department: dept.department,
          role: pick(dept.roles),
          currentCampId: null,
          currentBedId: null,
          checkInAt: historical ? daysAgo(90 + i * 5) : null,
          checkOutAt: historical ? daysAgo(5 + i * 3) : null,
          status: group.status,
        });
        workerSeq += 1;
      }
    }

    // Sign-in profiles (demo mode lists these; Supabase links them by email) ---
    const [first, second, third] = campIds;
    if (!first || !second || !third) throw new Error("Expected three camps");
    await tx.insert(appUsers).values([
      { email: "admin@campman.example", fullName: "Priya Raman", role: "admin", campId: null },
      { email: "tokyo.manager@campman.example", fullName: "Kenta Mori", role: "camp_manager", campId: first.id },
      { email: "kolkata.manager@campman.example", fullName: "Sourav Ghosh", role: "camp_manager", campId: second.id },
      { email: "dubai.manager@campman.example", fullName: "Fatima Al Zaabi", role: "camp_manager", campId: third.id },
      { email: "maintenance@campman.example", fullName: "Joseph Mathew", role: "maintenance", campId: null },
    ]);
    console.log("  Users: 1 admin, 3 camp managers, 1 maintenance");
  });

  console.log("Done.");
}

main()
  .catch((error: unknown) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await client.end({ timeout: 5 });
  });
