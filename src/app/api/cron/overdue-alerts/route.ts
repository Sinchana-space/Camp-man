import { type NextRequest } from "next/server";
import { getDb } from "@/db";
import { runOverdueCheck } from "@/server/notify";

export const dynamic = "force-dynamic";

/**
 * Sends overdue-repair notifications. Call it on a schedule (vercel.json runs it
 * every 30 minutes) with `Authorization: Bearer $CRON_SECRET`.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization");
  if (secret ? auth !== `Bearer ${secret}` : process.env.NODE_ENV === "production") {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await runOverdueCheck(getDb());
  return Response.json({ ok: true, ...result });
}
