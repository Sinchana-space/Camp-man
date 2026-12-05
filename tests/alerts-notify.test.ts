import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import { findOverdueAlertIds, notifyAlert, runOverdueCheck } from "@/server/notify";
import { createAlert, setAlertStatus } from "@/server/services/alerts";
import { createFixture, type Fixture } from "./helpers";

let f: Fixture;
beforeEach(async () => {
  f = await createFixture();
  vi.spyOn(console, "info").mockImplementation(() => undefined);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await f.close();
});

const base = { title: "Leak", description: "", category: "plumbing" as const, reportedBy: "Tester" };

describe("repair alerts", () => {
  it("creates an alert and derives the room from the bed", async () => {
    const r = await createAlert(f.db, f.maintenance, { ...base, priority: "high", campId: f.campA, bedId: f.bedsA1[0] });
    expect(r.ok).toBe(true);
    const [alert] = await f.db.select().from(schema.repairAlerts);
    expect(alert?.roomId).toBe(f.roomA1);
    expect(alert?.status).toBe("open");
  });

  it("rejects a bed from another camp", async () => {
    const r = await createAlert(f.db, f.admin, { ...base, priority: "low", campId: f.campA, bedId: f.bedsB1[0] });
    expect(r).toMatchObject({ ok: false, error: expect.stringMatching(/not in the selected camp/) });
  });

  it("sets resolved_at when resolved and clears it when reopened", async () => {
    const r = await createAlert(f.db, f.admin, { ...base, priority: "medium", campId: f.campA });
    const alertId = r.data?.alertId ?? "";
    await setAlertStatus(f.db, f.maintenance, { alertId, status: "in_progress" });
    await setAlertStatus(f.db, f.maintenance, { alertId, status: "resolved" });
    let [row] = await f.db.select().from(schema.repairAlerts).where(eq(schema.repairAlerts.id, alertId));
    expect(row?.resolvedAt).toBeInstanceOf(Date);
    await setAlertStatus(f.db, f.admin, { alertId, status: "open" });
    [row] = await f.db.select().from(schema.repairAlerts).where(eq(schema.repairAlerts.id, alertId));
    expect(row?.resolvedAt).toBeNull();
  });

  it("keeps camp managers to their own camp's alerts", async () => {
    const r = await createAlert(f.db, f.managerB, { ...base, priority: "low", campId: f.campA });
    expect(r.ok).toBe(false);
  });
});

describe("notifications", () => {
  it("falls back to the console channel and never sends the same notification twice", async () => {
    const r = await createAlert(f.db, f.admin, { ...base, priority: "critical", campId: f.campA });
    const alertId = r.data?.alertId ?? "";
    expect(await notifyAlert(f.db, alertId, "critical_alert")).toEqual({ sent: 1, skipped: 0, failed: 0 });
    expect(await notifyAlert(f.db, alertId, "critical_alert")).toEqual({ sent: 0, skipped: 1, failed: 0 });
    const log = await f.db.select().from(schema.notificationLog);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ channel: "console", status: "sent", kind: "critical_alert" });
  });

  it("finds alerts past their SLA and notifies each once", async () => {
    const created = await createAlert(f.db, f.admin, { ...base, priority: "high", campId: f.campA });
    const alertId = created.data?.alertId ?? "";
    expect(await findOverdueAlertIds(f.db)).toEqual([]);
    const later = new Date(Date.now() + 25 * 3_600_000);
    expect(await findOverdueAlertIds(f.db, later)).toEqual([alertId]);
    expect(await runOverdueCheck(f.db, later)).toMatchObject({ overdue: 1, sent: 1 });
    expect(await runOverdueCheck(f.db, later)).toMatchObject({ overdue: 1, sent: 0, skipped: 1 });
  });
});
