import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { LiveClock } from "@/components/live-clock";
import { ScanBedActions } from "@/components/scan-bed-actions";
import { Badge, PeepAvatar } from "@/components/ui";
import { getDb } from "@/db";
import { getCampById, getCampRooms, getCampTree, getWorkers } from "@/db/queries";
import { beds } from "@/db/schema";
import { getLocale, getT } from "@/i18n/server";
import { formatCampLocalTime } from "@/lib/time";
import { BED_STATUS_STYLE } from "@/lib/ui-styles";
import { requireUser } from "@/server/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Bed" };

export default async function ScanBedPage({ params }: { params: Promise<{ bedId: string }> }) {
  const { bedId } = await params;
  await requireUser(`/scan/bed/${bedId}`);
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  if (!/^[0-9a-f-]{36}$/i.test(bedId)) notFound();
  const [row] = await getDb().select({ campId: beds.campId, roomId: beds.roomId }).from(beds).where(eq(beds.id, bedId));
  if (!row) notFound();
  const [camp, rooms, tree, workers] = await Promise.all([getCampById(row.campId), getCampRooms(row.campId), getCampTree(), getWorkers({ campId: row.campId })]);
  const room = rooms.find((r) => r.id === row.roomId);
  const bed = room?.beds.find((b) => b.id === bedId);
  if (!camp || !room || !bed) notFound();

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <section className="card p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold tracking-wider text-brand-700">
              {camp.code} · {t("common.room")} {room.roomNumber}
            </p>
            <h1 className="font-mono text-3xl font-extrabold">{bed.bedCode}</h1>
          </div>
          <Badge className={BED_STATUS_STYLE[bed.status].chip}>{t(`bedStatus.${bed.status}` as const)}</Badge>
        </div>
        <LiveClock timezone={camp.timezone} variant="inline" className="mt-3" />
        {bed.occupant ? (
          <Link href={`/workers/${bed.occupant.id}`} className="mt-4 flex items-center gap-3 rounded-2xl bg-stone-50 p-3 ring-1 ring-stone-200">
            <PeepAvatar seed={bed.occupant.employeeCode} size={48} />
            <span>
              <span className="block font-semibold">{bed.occupant.fullName}</span>
              <span className="block text-xs text-stone-500">
                {bed.occupant.employeeCode} · {bed.occupant.department} ·{" "}
                {t("camp.in", { time: formatCampLocalTime(bed.occupant.checkInAt, camp.timezone, { locale }) })}
              </span>
            </span>
          </Link>
        ) : bed.notes ? (
          <p className="mt-3 text-sm text-stone-600">{bed.notes}</p>
        ) : null}
        {bed.openAlerts > 0 ? <p className="mt-3 text-sm font-semibold text-rose-700">{t("camp.openAlerts", { n: bed.openAlerts })}</p> : null}
      </section>
      <section className="card p-5">
        <ScanBedActions bed={bed} campId={camp.id} campName={camp.name} campTimezone={camp.timezone} roomId={room.id} tree={tree} workers={workers} />
      </section>
      <Link href={`/scan/room/${room.id}`} className="btn-ghost w-full">
        {t("scan.wholeRoom", { room: room.roomNumber })}
      </Link>
    </div>
  );
}
