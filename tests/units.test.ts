import { describe, expect, it } from "vitest";
import { can, type Actor } from "@/lib/permissions";
import { formatCampLocalTime, getUtcOffsetLabel, isValidTimeZone, resolveTimeZone } from "@/lib/time";
import { createSessionToken, verifySessionToken } from "@/server/session-token";

const d = new Date("2026-12-05T09:30:15Z");

describe("time", () => {
  it("formats camp local time in the camp's zone", () => {
    expect(formatCampLocalTime(d, "Asia/Kolkata")).toBe("05 Dec 2026, 15:00");
    expect(formatCampLocalTime(d, "Asia/Tokyo", { withDate: false, withSeconds: true })).toBe("18:30:15");
    expect(getUtcOffsetLabel("Asia/Kolkata", d)).toBe("UTC+5:30");
  });

  it("falls back to UTC for invalid zones and never throws", () => {
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
    expect(resolveTimeZone("Mars/Olympus")).toBe("UTC");
    expect(formatCampLocalTime(d, "Mars/Olympus")).toBe("05 Dec 2026, 09:30");
    expect(formatCampLocalTime("not a date", "Asia/Tokyo")).toBe("—");
  });
});

describe("permissions", () => {
  const manager: Actor = { userId: "u", name: "M", email: "m@x", role: "camp_manager", campId: "camp-1" };
  it("scopes managers to their camp", () => {
    expect(can(manager, "workers.move", "camp-1")).toBe(true);
    expect(can(manager, "workers.move", "camp-2")).toBe(false);
    expect(can(manager, "notifications.view")).toBe(false);
  });
  it("denies anonymous users", () => {
    expect(can(null, "alerts.create")).toBe(false);
  });
});

describe("demo session token", () => {
  const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
  it("round-trips and rejects tampering or expiry", () => {
    const { token } = createSessionToken(id);
    expect(verifySessionToken(token)).toBe(id);
    expect(verifySessionToken(token.replace(id, "1f8fad5b-d9cb-469f-a165-70867728950e"))).toBeNull();
    expect(verifySessionToken(token, Date.now() + 8 * 24 * 3_600_000)).toBeNull();
  });
});
