import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import { assignWorker, setBedStatus, transferOrCheckout } from "@/server/services/placement";
import { bedStatus, createFixture, stays, worker, type Fixture } from "./helpers";

let f: Fixture;
beforeEach(async () => {
  f = await createFixture();
});
afterEach(async () => {
  await f.close();
});

const w = (i: number) => f.workers[i] ?? "";
const a1 = (i: number) => f.bedsA1[i] ?? "";
const b1 = (i: number) => f.bedsB1[i] ?? "";

describe("assignWorkerToBed", () => {
  it("assigns an available bed, occupies it, opens a stay and writes an audit log", async () => {
    const r = await assignWorker(f.db, f.admin, { workerId: w(0), campId: f.campA, roomId: f.roomA1, bedId: a1(0) });
    expect(r).toEqual({ ok: true, data: { workerId: w(0), bedId: a1(0) } });
    expect(await bedStatus(f.db, a1(0))).toBe("occupied");
    const wk = await worker(f.db, w(0));
    expect(wk.currentBedId).toBe(a1(0));
    expect(wk.currentCampId).toBe(f.campA);
    expect(wk.status).toBe("active");
    expect(wk.checkInAt).toBeInstanceOf(Date);
    const s = await stays(f.db, w(0));
    expect(s).toHaveLength(1);
    expect(s[0]?.checkOutAt).toBeNull();
    const logs = await f.db.select().from(schema.campAuditLogs).where(eq(schema.campAuditLogs.campId, f.campA));
    expect(logs.map((l) => l.actionType)).toContain("worker_assigned");
    expect(logs[0]?.actor).toContain("Admin");
  });

  it("rejects a bed that is already occupied", async () => {
    await assignWorker(f.db, f.admin, { workerId: w(0), campId: f.campA, roomId: f.roomA1, bedId: a1(0) });
    const r = await assignWorker(f.db, f.admin, { workerId: w(1), campId: f.campA, roomId: f.roomA1, bedId: a1(0) });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/occupied, not available/);
    expect((await worker(f.db, w(1))).currentBedId).toBeNull();
  });

  it("rejects a worker who already has a bed", async () => {
    await assignWorker(f.db, f.admin, { workerId: w(0), campId: f.campA, roomId: f.roomA1, bedId: a1(0) });
    const r = await assignWorker(f.db, f.admin, { workerId: w(0), campId: f.campA, roomId: f.roomA1, bedId: a1(1) });
    expect(r).toMatchObject({ ok: false, error: expect.stringMatching(/already has a bed/) });
    expect(await bedStatus(f.db, a1(1))).toBe("available");
  });

  it("rejects a bed that does not belong to the given room and camp", async () => {
    const r = await assignWorker(f.db, f.admin, { workerId: w(0), campId: f.campA, roomId: f.roomA1, bedId: b1(0) });
    expect(r).toMatchObject({ ok: false, error: expect.stringMatching(/does not belong/) });
    expect(await bedStatus(f.db, b1(0))).toBe("available");
  });

  it("rejects beds in maintenance rooms, maintenance/reserved beds and inactive camps", async () => {
    const inRoom = await assignWorker(f.db, f.admin, { workerId: w(0), campId: f.campA, roomId: f.roomA2Maintenance, bedId: f.bedA2 });
    expect(inRoom).toMatchObject({ ok: false, error: expect.stringMatching(/under maintenance/) });

    await setBedStatus(f.db, f.admin, { bedId: a1(2), status: "reserved" });
    const reserved = await assignWorker(f.db, f.admin, { workerId: w(0), campId: f.campA, roomId: f.roomA1, bedId: a1(2) });
    expect(reserved).toMatchObject({ ok: false, error: expect.stringMatching(/reserved/) });

    const inactive = await assignWorker(f.db, f.admin, { workerId: w(0), campId: f.inactiveCamp, roomId: f.roomInactive, bedId: f.bedInactive });
    expect(inactive).toMatchObject({ ok: false, error: expect.stringMatching(/inactive/) });
  });

  it("validates input with Zod", async () => {
    const r = await assignWorker(f.db, f.admin, { workerId: "nope", campId: f.campA, roomId: f.roomA1, bedId: a1(0) });
    expect(r).toMatchObject({ ok: false, error: expect.stringMatching(/Worker is missing or invalid/) });
  });

  it("never lets two workers end up in the same bed when assigned concurrently", async () => {
    const results = await Promise.all(
      [0, 1, 2].map((i) => assignWorker(f.db, f.admin, { workerId: w(i), campId: f.campA, roomId: f.roomA1, bedId: a1(0) })),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const holders = await f.db.select().from(schema.workers).where(eq(schema.workers.currentBedId, a1(0)));
    expect(holders).toHaveLength(1);
  });
});

describe("transferOrCheckoutWorker", () => {
  beforeEach(async () => {
    await assignWorker(f.db, f.admin, { workerId: w(0), campId: f.campA, roomId: f.roomA1, bedId: a1(0) });
  });

  it("transfers across camps: frees the old bed, occupies the new one, closes and opens stays", async () => {
    const r = await transferOrCheckout(f.db, f.admin, {
      workerId: w(0),
      action: "transfer",
      targetCampId: f.campB,
      targetRoomId: f.roomB1,
      targetBedId: b1(0),
    });
    expect(r.ok).toBe(true);
    expect(await bedStatus(f.db, a1(0))).toBe("available");
    expect(await bedStatus(f.db, b1(0))).toBe("occupied");
    const wk = await worker(f.db, w(0));
    expect(wk.currentCampId).toBe(f.campB);
    expect(wk.currentBedId).toBe(b1(0));
    const s = await stays(f.db, w(0));
    expect(s).toHaveLength(2);
    expect(s.find((x) => x.bedId === a1(0))?.endReason).toBe("transferred");
    expect(s.find((x) => x.bedId === b1(0))?.checkOutAt).toBeNull();
    const logs = await f.db.select().from(schema.campAuditLogs);
    expect(logs.map((l) => l.actionType)).toEqual(expect.arrayContaining(["worker_transferred_out", "worker_transferred_in"]));
  });

  it("rejects a transfer into an unavailable bed and changes nothing", async () => {
    await assignWorker(f.db, f.admin, { workerId: w(1), campId: f.campA, roomId: f.roomA1, bedId: a1(1) });
    const r = await transferOrCheckout(f.db, f.admin, {
      workerId: w(0),
      action: "transfer",
      targetCampId: f.campA,
      targetRoomId: f.roomA1,
      targetBedId: a1(1),
    });
    expect(r.ok).toBe(false);
    expect(await bedStatus(f.db, a1(0))).toBe("occupied");
    expect((await worker(f.db, w(0))).currentBedId).toBe(a1(0));
    expect(await stays(f.db, w(0))).toHaveLength(1);
  });

  it("requires a target bed for transfers", async () => {
    const r = await transferOrCheckout(f.db, f.admin, { workerId: w(0), action: "transfer" });
    expect(r).toMatchObject({ ok: false, error: "Choose a target camp." });
  });

  it("checks out: frees the bed, clears camp and bed, sets checked_out and closes the stay", async () => {
    const r = await transferOrCheckout(f.db, f.admin, { workerId: w(0), action: "checkout" });
    expect(r.ok).toBe(true);
    expect(await bedStatus(f.db, a1(0))).toBe("available");
    const wk = await worker(f.db, w(0));
    expect(wk).toMatchObject({ currentBedId: null, currentCampId: null, status: "checked_out" });
    expect(wk.checkOutAt).toBeInstanceOf(Date);
    const [stay] = await stays(f.db, w(0));
    expect(stay?.endReason).toBe("checked_out");
    expect(stay?.checkOutAt).toBeInstanceOf(Date);
  });

  it("rejects checking out a worker who is not in a camp", async () => {
    const r = await transferOrCheckout(f.db, f.admin, { workerId: w(3), action: "checkout" });
    expect(r).toMatchObject({ ok: false, error: expect.stringMatching(/not checked in/) });
  });
});

describe("updateBedStatus", () => {
  it("toggles between available, maintenance and reserved", async () => {
    expect((await setBedStatus(f.db, f.admin, { bedId: a1(0), status: "maintenance", notes: "Broken slat" })).ok).toBe(true);
    expect(await bedStatus(f.db, a1(0))).toBe("maintenance");
    expect((await setBedStatus(f.db, f.admin, { bedId: a1(0), status: "available" })).ok).toBe(true);
    expect(await bedStatus(f.db, a1(0))).toBe("available");
  });

  it("blocks manual changes to a bed occupied by an active worker", async () => {
    await assignWorker(f.db, f.admin, { workerId: w(0), campId: f.campA, roomId: f.roomA1, bedId: a1(0) });
    const r = await setBedStatus(f.db, f.admin, { bedId: a1(0), status: "maintenance" });
    expect(r).toMatchObject({ ok: false, error: expect.stringMatching(/occupied by Worker W1/) });
    expect(await bedStatus(f.db, a1(0))).toBe("occupied");
  });

  it("does not accept 'occupied' as a manual status", async () => {
    const r = await setBedStatus(f.db, f.admin, { bedId: a1(0), status: "occupied" as "available" });
    expect(r.ok).toBe(false);
  });
});

describe("role permissions", () => {
  it("lets a camp manager move workers only in their own camp", async () => {
    const own = await assignWorker(f.db, f.managerA, { workerId: w(0), campId: f.campA, roomId: f.roomA1, bedId: a1(0) });
    expect(own.ok).toBe(true);
    const other = await assignWorker(f.db, f.managerA, { workerId: w(1), campId: f.campB, roomId: f.roomB1, bedId: b1(0) });
    expect(other).toMatchObject({ ok: false, error: expect.stringMatching(/permission/) });
    const checkoutOther = await transferOrCheckout(f.db, f.managerB, { workerId: w(0), action: "checkout" });
    expect(checkoutOther).toMatchObject({ ok: false, error: expect.stringMatching(/own camp/) });
  });

  it("lets a camp manager transfer their worker out to another camp", async () => {
    await assignWorker(f.db, f.managerA, { workerId: w(0), campId: f.campA, roomId: f.roomA1, bedId: a1(0) });
    const r = await transferOrCheckout(f.db, f.managerA, {
      workerId: w(0),
      action: "transfer",
      targetCampId: f.campB,
      targetRoomId: f.roomB1,
      targetBedId: b1(1),
    });
    expect(r.ok).toBe(true);
  });

  it("does not let maintenance staff move workers, but lets them change bed status", async () => {
    const move = await assignWorker(f.db, f.maintenance, { workerId: w(0), campId: f.campA, roomId: f.roomA1, bedId: a1(0) });
    expect(move.ok).toBe(false);
    const bed = await setBedStatus(f.db, f.maintenance, { bedId: a1(0), status: "maintenance" });
    expect(bed.ok).toBe(true);
  });
});
