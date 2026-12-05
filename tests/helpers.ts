import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import type { Actor } from "@/lib/permissions";
import type { AppDatabase } from "@/server/db-types";

export interface Fixture {
  db: AppDatabase;
  close: () => Promise<void>;
  campA: string;
  campB: string;
  inactiveCamp: string;
  roomA1: string;
  roomA2Maintenance: string;
  roomB1: string;
  bedsA1: string[]; // 3 available beds in camp A room 1
  bedA2: string; // bed in a maintenance room
  bedsB1: string[]; // 2 available beds in camp B
  bedInactive: string;
  roomInactive: string;
  workers: string[]; // 4 workers without a bed
  admin: Actor;
  managerA: Actor;
  managerB: Actor;
  maintenance: Actor;
}

/** Fresh in-memory Postgres (PGlite) with the real migrations and a small fixture. */
export async function createFixture(): Promise<Fixture> {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });

  const [campA, campB, inactive] = await db
    .insert(schema.camps)
    .values([
      { name: "Alpha", code: "A", location: "Tokyo", timezone: "Asia/Tokyo", capacityBeds: 4 },
      { name: "Bravo", code: "B", location: "Dubai", timezone: "Asia/Dubai", capacityBeds: 2 },
      { name: "Closed", code: "C", location: "Nowhere", timezone: "Not/AZone", capacityBeds: 1, status: "inactive" },
    ])
    .returning();
  if (!campA || !campB || !inactive) throw new Error("fixture camps");

  const [roomA1, roomA2, roomB1, roomC1] = await db
    .insert(schema.rooms)
    .values([
      { campId: campA.id, roomNumber: "101", floor: 1, roomType: "Std", maxBeds: 3 },
      { campId: campA.id, roomNumber: "102", floor: 1, roomType: "Std", maxBeds: 1, status: "maintenance" },
      { campId: campB.id, roomNumber: "201", floor: 2, roomType: "Std", maxBeds: 2 },
      { campId: inactive.id, roomNumber: "301", floor: 3, roomType: "Std", maxBeds: 1 },
    ])
    .returning();
  if (!roomA1 || !roomA2 || !roomB1 || !roomC1) throw new Error("fixture rooms");

  const bedRows = await db
    .insert(schema.beds)
    .values([
      { campId: campA.id, roomId: roomA1.id, bedCode: "101-A" },
      { campId: campA.id, roomId: roomA1.id, bedCode: "101-B" },
      { campId: campA.id, roomId: roomA1.id, bedCode: "101-C" },
      { campId: campA.id, roomId: roomA2.id, bedCode: "102-A" },
      { campId: campB.id, roomId: roomB1.id, bedCode: "201-A" },
      { campId: campB.id, roomId: roomB1.id, bedCode: "201-B" },
      { campId: inactive.id, roomId: roomC1.id, bedCode: "301-A" },
    ])
    .returning();
  const id = (i: number) => {
    const b = bedRows[i];
    if (!b) throw new Error("fixture bed");
    return b.id;
  };

  const workerRows = await db
    .insert(schema.workers)
    .values(
      ["W1", "W2", "W3", "W4"].map((code) => ({
        employeeCode: code,
        fullName: `Worker ${code}`,
        department: "Civil",
        role: "Mason",
        status: "active" as const,
      })),
    )
    .returning();

  const users = await db
    .insert(schema.appUsers)
    .values([
      { email: "admin@test", fullName: "Admin", role: "admin" as const },
      { email: "ma@test", fullName: "Manager A", role: "camp_manager" as const, campId: campA.id },
      { email: "mb@test", fullName: "Manager B", role: "camp_manager" as const, campId: campB.id },
      { email: "fix@test", fullName: "Fixer", role: "maintenance" as const },
    ])
    .returning();
  const actor = (i: number): Actor => {
    const u = users[i];
    if (!u) throw new Error("fixture user");
    return { userId: u.id, name: u.fullName, email: u.email, role: u.role, campId: u.campId };
  };

  return {
    db,
    close: () => client.close(),
    campA: campA.id,
    campB: campB.id,
    inactiveCamp: inactive.id,
    roomA1: roomA1.id,
    roomA2Maintenance: roomA2.id,
    roomB1: roomB1.id,
    bedsA1: [id(0), id(1), id(2)],
    bedA2: id(3),
    bedsB1: [id(4), id(5)],
    bedInactive: id(6),
    roomInactive: roomC1.id,
    workers: workerRows.map((w) => w.id),
    admin: actor(0),
    managerA: actor(1),
    managerB: actor(2),
    maintenance: actor(3),
  };
}

export async function bedStatus(db: AppDatabase, bedId: string) {
  const [bed] = await db.select().from(schema.beds).where(eq(schema.beds.id, bedId));
  return bed?.status;
}

export async function worker(db: AppDatabase, workerId: string) {
  const [w] = await db.select().from(schema.workers).where(eq(schema.workers.id, workerId));
  if (!w) throw new Error("worker missing");
  return w;
}

export async function stays(db: AppDatabase, workerId: string) {
  return db.select().from(schema.workerStays).where(eq(schema.workerStays.workerId, workerId));
}
