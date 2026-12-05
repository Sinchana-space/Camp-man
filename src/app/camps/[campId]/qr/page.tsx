import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { getCampById, getCampRooms } from "@/db/queries";
import { getT } from "@/i18n/server";
import { requireUser } from "@/server/auth";
import { appOrigin, qrSvg } from "@/server/qr";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "QR codes" };

function QrLabel({ svg, title, subtitle, room }: { svg: string; title: string; subtitle: string; room?: boolean }) {
  return (
    <figure className={`flex break-inside-avoid flex-col items-center rounded-2xl border border-stone-300 bg-[#fff] p-3 text-center text-[#17171c] ${room ? "border-2 border-[#17171c]" : ""}`}>
      {/* The SVG comes from the qrcode library, generated from our own URL. */}
      <div className="w-full max-w-[150px] [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
      <figcaption className="mt-1.5">
        <span className="block font-mono text-sm font-bold">{title}</span>
        <span className="block text-[10px] text-[#57534e]">{subtitle}</span>
      </figcaption>
    </figure>
  );
}

export default async function CampQrPage({ params }: { params: Promise<{ campId: string }> }) {
  const { campId } = await params;
  await requireUser(`/camps/${campId}/qr`);
  const t = await getT();
  const camp = await getCampById(campId);
  if (!camp) notFound();
  const [rooms, origin] = await Promise.all([getCampRooms(camp.id), appOrigin()]);

  const sections = await Promise.all(
    rooms.map(async (room) => ({
      room,
      roomSvg: await qrSvg(`${origin}/scan/room/${room.id}`),
      beds: await Promise.all(room.beds.map(async (bed) => ({ bed, svg: await qrSvg(`${origin}/scan/bed/${bed.id}`) }))),
    })),
  );

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href={`/camps/${camp.id}`} className="btn-ghost px-2 py-1 text-sm">
            {t("qr.back", { camp: camp.name })}
          </Link>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight">{t("qr.title", { camp: `${camp.code} · ${camp.name}` })}</h1>
          <p className="text-sm text-stone-600">{t("qr.subtitle")}</p>
        </div>
        <PrintButton label={t("qr.print")} />
      </div>
      {sections.map(({ room, roomSvg, beds }) => (
        <section key={room.id} className="break-inside-avoid">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-stone-500">
            {t("common.room")} {room.roomNumber} · {t("camp.floor", { n: room.floor })}
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6 print:grid-cols-5">
            <QrLabel svg={roomSvg} title={`${camp.code} · ${room.roomNumber}`} subtitle={t("qr.roomLabel")} room />
            {beds.map(({ bed, svg }) => (
              <QrLabel key={bed.id} svg={svg} title={bed.bedCode} subtitle={t("qr.bedLabel", { camp: camp.code })} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
