import "server-only";

import { and, eq, ne, sql } from "drizzle-orm";
import { camps, notificationLog, repairAlerts, rooms, beds } from "@/db/schema";
import { ALERT_SLA_HOURS, type NotificationChannel, type NotificationKind } from "@/lib/constants";
import { formatCampLocalTime } from "@/lib/time";
import type { AppDatabase } from "./db-types";

/*
 * Notification providers are picked from env vars:
 *   Email    -> Resend   (RESEND_API_KEY, NOTIFY_EMAIL_FROM, NOTIFY_EMAIL_TO)
 *   WhatsApp -> Twilio   (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_WHATSAPP_FROM, NOTIFY_WHATSAPP_TO)
 * With no provider configured, messages are written to the server console
 * (channel "console") so the flow is visible without paid credentials.
 */

interface Channel {
  channel: NotificationChannel;
  recipient: string;
  send: (subject: string, body: string) => Promise<void>;
}

const list = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

export function configuredChannels(): Channel[] {
  const channels: Channel[] = [];
  const emailTo = list(process.env.NOTIFY_EMAIL_TO);
  if (process.env.RESEND_API_KEY && emailTo.length > 0) {
    channels.push({
      channel: "email",
      recipient: emailTo.join(", "),
      send: async (subject, body) => {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: process.env.NOTIFY_EMAIL_FROM ?? "Camp-Man <alerts@example.com>",
            to: emailTo,
            subject,
            text: body,
          }),
        });
        if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
      },
    });
  }

  const waTo = list(process.env.NOTIFY_WHATSAPP_TO);
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_WHATSAPP_FROM;
  if (sid && token && from && waTo.length > 0) {
    channels.push({
      channel: "whatsapp",
      recipient: waTo.join(", "),
      send: async (_subject, body) => {
        for (const to of waTo) {
          const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
            method: "POST",
            headers: {
              Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
              "Content-Type": "application/x-www-form-urlencoded",
            },
            body: new URLSearchParams({
              From: from.startsWith("whatsapp:") ? from : `whatsapp:${from}`,
              To: to.startsWith("whatsapp:") ? to : `whatsapp:${to}`,
              Body: body.slice(0, 1500),
            }),
          });
          if (!res.ok) throw new Error(`Twilio ${res.status}: ${(await res.text()).slice(0, 300)}`);
        }
      },
    });
  }

  if (channels.length === 0) {
    channels.push({
      channel: "console",
      recipient: "server log",
      send: async (subject, body) => {
        console.info(`\n[camp-man notification] ${subject}\n${body}\n`);
      },
    });
  }
  return channels;
}

async function loadAlert(db: AppDatabase, alertId: string) {
  const [row] = await db
    .select({ alert: repairAlerts, campName: camps.name, campCode: camps.code, timezone: camps.timezone, roomNumber: rooms.roomNumber, bedCode: beds.bedCode })
    .from(repairAlerts)
    .innerJoin(camps, eq(camps.id, repairAlerts.campId))
    .leftJoin(rooms, eq(rooms.id, repairAlerts.roomId))
    .leftJoin(beds, eq(beds.id, repairAlerts.bedId))
    .where(eq(repairAlerts.id, alertId));
  return row ?? null;
}

/**
 * Sends one notification per channel for an alert. The unique (alert, kind,
 * channel) index makes this idempotent: calling it twice never double-sends.
 */
export async function notifyAlert(db: AppDatabase, alertId: string, kind: NotificationKind): Promise<{ sent: number; skipped: number; failed: number }> {
  const stats = { sent: 0, skipped: 0, failed: 0 };
  const row = await loadAlert(db, alertId);
  if (!row) return stats;
  const { alert } = row;
  const where = row.bedCode ? `bed ${row.bedCode}` : row.roomNumber ? `room ${row.roomNumber}` : "common area";
  const baseUrl = process.env.APP_URL ?? "";
  const subject =
    kind === "critical_alert"
      ? `[Camp-Man] CRITICAL: ${alert.title} (${row.campCode})`
      : `[Camp-Man] Overdue ${alert.priority} repair: ${alert.title} (${row.campCode})`;
  const body = [
    kind === "critical_alert" ? "A critical repair alert was reported." : `This ${alert.priority} alert is past its ${ALERT_SLA_HOURS[alert.priority]}h target.`,
    `Camp: ${row.campName} (${row.campCode}), ${where}`,
    `Issue: ${alert.title} [${alert.category}]`,
    alert.description ? `Details: ${alert.description}` : "",
    `Reported by ${alert.reportedBy} at ${formatCampLocalTime(alert.createdAt, row.timezone)} local time`,
    `Status: ${alert.status}`,
    baseUrl ? `Open: ${baseUrl}/alerts?q=${encodeURIComponent(alert.title)}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  for (const ch of configuredChannels()) {
    const [claimed] = await db
      .insert(notificationLog)
      .values({ alertId, kind, channel: ch.channel, recipient: ch.recipient, status: "skipped", message: subject })
      .onConflictDoNothing()
      .returning({ id: notificationLog.id });
    if (!claimed) {
      stats.skipped += 1;
      continue;
    }
    try {
      await ch.send(subject, body);
      await db.update(notificationLog).set({ status: "sent" }).where(eq(notificationLog.id, claimed.id));
      stats.sent += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[notify] ${ch.channel} failed`, message);
      await db.update(notificationLog).set({ status: "failed", error: message.slice(0, 1000) }).where(eq(notificationLog.id, claimed.id));
      stats.failed += 1;
    }
  }
  return stats;
}

/** Unresolved alerts older than their priority's SLA (see ALERT_SLA_HOURS). */
export async function findOverdueAlertIds(db: AppDatabase, now = new Date()): Promise<string[]> {
  const rows = await db
    .select({ id: repairAlerts.id })
    .from(repairAlerts)
    .where(
      and(
        ne(repairAlerts.status, "resolved"),
        sql`${repairAlerts.createdAt} < ${now.toISOString()}::timestamptz - make_interval(hours => CASE ${repairAlerts.priority}
          WHEN 'critical' THEN ${sql.raw(String(ALERT_SLA_HOURS.critical))}
          WHEN 'high' THEN ${sql.raw(String(ALERT_SLA_HOURS.high))}
          WHEN 'medium' THEN ${sql.raw(String(ALERT_SLA_HOURS.medium))}
          ELSE ${sql.raw(String(ALERT_SLA_HOURS.low))} END)`,
      ),
    );
  return rows.map((r) => r.id);
}

export async function runOverdueCheck(db: AppDatabase, now = new Date()) {
  const ids = await findOverdueAlertIds(db, now);
  const totals = { overdue: ids.length, sent: 0, skipped: 0, failed: 0 };
  for (const id of ids) {
    const r = await notifyAlert(db, id, "overdue_alert");
    totals.sent += r.sent;
    totals.skipped += r.skipped;
    totals.failed += r.failed;
  }
  return totals;
}
