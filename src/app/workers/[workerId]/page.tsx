import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DocumentPanel } from "@/components/document-panel";
import { Badge, Icon3d, PeepAvatar } from "@/components/ui";
import { WorkerActions } from "@/components/worker-actions";
import { getCampTree, getWorkerProfile } from "@/db/queries";
import { getLocale, getT } from "@/i18n/server";
import { can } from "@/lib/permissions";
import { formatCampLocalTime } from "@/lib/time";
import type { WorkerListItem } from "@/lib/types";
import { WORKER_STATUS_STYLE, cx } from "@/lib/ui-styles";
import { requireUser } from "@/server/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Worker profile" };

function durationDays(fromIso: string, toIso: string | null, nowMs: number): number {
  const end = toIso ? Date.parse(toIso) : nowMs;
  return Math.max(0, Math.round((end - Date.parse(fromIso)) / 86_400_000));
}

export default async function WorkerProfilePage({ params }: { params: Promise<{ workerId: string }> }) {
  const { workerId } = await params;
  const viewer = await requireUser(`/workers/${workerId}`);
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const profile = await getWorkerProfile(workerId);
  if (!profile) notFound();
  const tree = await getCampTree();
  const { worker, stays, documents, events } = profile;
  const nowMs = Date.now();
  const today = new Date(nowMs).toISOString().slice(0, 10);
  const canDocs = can(viewer, "documents.write") && (viewer.role !== "camp_manager" || !worker.currentCampId || worker.currentCampId === viewer.campId);

  const listItem: WorkerListItem = {
    id: worker.id,
    employeeCode: worker.employeeCode,
    fullName: worker.fullName,
    phone: worker.phone,
    department: worker.department,
    role: worker.role,
    status: worker.status,
    currentCampId: worker.currentCampId,
    currentCampName: worker.campName,
    currentCampTimezone: worker.campTimezone,
    currentBedId: worker.currentBedId,
    currentBedCode: worker.bedCode,
    currentRoomNumber: worker.roomNumber,
    checkInAt: worker.checkInAt,
    checkOutAt: worker.checkOutAt,
  };
  const totalDays = stays.reduce((sum, s) => sum + durationDays(s.checkInAt, s.checkOutAt, nowMs), 0);

  return (
    <div className="space-y-6">
      <Link href="/workers" className="btn-ghost px-2 py-1 text-sm">
        {t("workers.back")}
      </Link>
      <section className="card flex flex-wrap items-center gap-5 p-6">
        <PeepAvatar seed={worker.employeeCode} size={88} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-extrabold tracking-tight">{worker.fullName}</h1>
            <Badge className={WORKER_STATUS_STYLE[worker.status]}>{t(`workerStatus.${worker.status}` as const)}</Badge>
          </div>
          <p className="mt-1 text-stone-600">
            {worker.employeeCode} · {worker.department} · {worker.role}
            {worker.phone ? (
              <>
                {" · "}
                <a href={`tel:${worker.phone.replace(/\s+/g, "")}`} className="hover:text-brand-700" dir="ltr">
                  {worker.phone}
                </a>
              </>
            ) : null}
          </p>
          <p className="mt-2 text-sm">
            {worker.bedCode ? (
              <>
                <Link href={`/camps/${worker.currentCampId}`} className="font-semibold hover:text-brand-700">
                  {worker.campCode} · {worker.campName}
                </Link>
                {` · ${t("common.room")} ${worker.roomNumber ?? "—"} · ${t("common.bed")} ${worker.bedCode} · `}
                {t("transfer.inSince", { time: formatCampLocalTime(worker.checkInAt, worker.campTimezone, { locale }) })}
              </>
            ) : (
              <span className="text-stone-500">{t("profile.noBed")}</span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <WorkerActions
            worker={listItem}
            tree={tree}
            subject={{
              id: worker.id,
              fullName: worker.fullName,
              employeeCode: worker.employeeCode,
              department: worker.department,
              role: worker.role,
              campName: worker.campName,
              campTimezone: worker.campTimezone,
              bedCode: worker.bedCode,
              checkInAt: worker.checkInAt,
            }}
          />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <section className="card p-5">
          <h2 className="mb-1 flex items-center gap-2 text-lg font-bold">
            <Icon3d name="travel" size={30} /> {t("profile.history")}
          </h2>
          <p className="mb-4 text-sm text-stone-500">{t("profile.historySummary", { stays: stays.length, days: totalDays })}</p>
          {stays.length === 0 ? (
            <p className="text-sm text-stone-500">{t("profile.noHistory")}</p>
          ) : (
            <ol className="relative space-y-4 border-s-2 border-stone-200 ps-5">
              {stays.map((s) => (
                <li key={s.id} className="relative">
                  <span
                    className={cx(
                      "absolute -start-[27px] top-1.5 size-3 rounded-full ring-4 ring-white",
                      s.checkOutAt ? (s.endReason === "transferred" ? "bg-violet-500" : "bg-stone-400") : "bg-emerald-500",
                    )}
                  />
                  <p className="text-sm font-semibold">
                    <Link href={`/camps/${s.campId}`} className="hover:text-brand-700">
                      {s.campCode} · {s.campName}
                    </Link>
                    <span className="font-normal text-stone-600">
                      {" "}
                      · {t("common.room")} {s.roomNumber ?? "—"} · {t("common.bed")} {s.bedCode ?? "—"}
                    </span>
                  </p>
                  <p className="text-xs text-stone-500">
                    {t("profile.checkedIn", { time: formatCampLocalTime(s.checkInAt, s.campTimezone, { locale }) })}
                    {s.checkOutAt
                      ? ` → ${formatCampLocalTime(s.checkOutAt, s.campTimezone, { locale })} (${t(`stayEnd.${s.endReason ?? "checked_out"}` as const)})`
                      : ` · ${t("profile.current")}`}
                    {` · ${t("profile.days", { n: durationDays(s.checkInAt, s.checkOutAt, nowMs) })}`}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="card p-5">
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
            <Icon3d name="lock" size={30} /> {t("profile.documents")}
          </h2>
          {can(viewer, "documents.write") ? (
            <DocumentPanel workerId={worker.id} documents={documents} canWrite={canDocs} today={today} />
          ) : (
            <p className="text-sm text-stone-500">{t("profile.docsRestricted")}</p>
          )}
        </section>
      </div>

      <section className="card p-5">
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
          <Icon3d name="calender" size={30} /> {t("profile.activity")}
        </h2>
        {events.length === 0 ? (
          <p className="text-sm text-stone-500">{t("camp.noActivity")}</p>
        ) : (
          <ol className="space-y-2.5">
            {events.map((e) => (
              <li key={e.id} className="flex flex-wrap gap-x-3 text-sm">
                <span className="w-40 shrink-0 font-mono text-xs leading-5 text-stone-500">
                  {formatCampLocalTime(e.createdAt, e.campTimezone, { locale })}
                </span>
                <span className="min-w-0 flex-1 text-stone-700">{e.summary}</span>
                <span className="text-xs text-stone-400">{e.actor}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
