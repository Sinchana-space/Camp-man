import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { QuickActions } from "@/components/quick-actions";
import { getDb } from "@/db";
import { getCampById, getCampRooms, getCampTree } from "@/db/queries";
import { rooms as roomsTable } from "@/db/schema";
import { getT } from "@/i18n/server";
import { BED_STATUS_STYLE, cx } from "@/lib/ui-styles";
import { requireUser } from "@/server/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Room" };

export default async function ScanRoomPage({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params;
  await requireUser(`/scan/room/${roomId}`);
  const t = await getT();
  if (!/^[0-9a-f-]{36}$/i.test(roomId)) notFound();
  const [row] = await getDb().select({ campId: roomsTable.campId }).from(roomsTable).where(eq(roomsTable.id, roomId));
  if (!row) notFound();
  const [camp, rooms, tree] = await Promise.all([getCampById(row.campId), getCampRooms(row.campId), getCampTree()]);
  const room = rooms.find((r) => r.id === roomId);
  if (!camp || !room) notFound();

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <section className="card p-5">
        <p className="text-xs font-bold tracking-wider text-brand-700">
          {camp.code} · {camp.name}
        </p>
        <h1 className="text-3xl font-extrabold">
          {t("common.room")} {room.roomNumber}
        </h1>
        <p className="text-sm text-stone-500">
          {room.roomType} · {t("camp.floor", { n: room.floor })}
          {room.status === "maintenance" ? ` · ${t("camp.roomMaintenance")}` : ""}
        </p>
        <ul className="mt-4 grid grid-cols-2 gap-2">
          {room.beds.map((b) => (
            <li key={b.id}>
              <Link href={`/scan/bed/${b.id}`} className={cx("block rounded-xl border p-3", BED_STATUS_STYLE[b.status].tile)}>
                <span className="block font-mono text-sm font-bold">{b.bedCode}</span>
                <span className="block text-xs text-stone-600">{b.occupant?.fullName ?? t(`bedStatus.${b.status}` as const)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <div className="flex justify-center">
        <QuickActions tree={tree} workers={[]} campId={camp.id} showAssign={false} />
      </div>
    </div>
  );
}
