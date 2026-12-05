"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n/client";
import type { TFunction } from "@/i18n/translate";
import { BED_STATUSES, type BedStatus } from "@/lib/constants";
import type { TimeLocale } from "@/lib/time";
import { formatCampLocalTime } from "@/lib/time";
import type { CampTreeNode, WorkerListItem, WorkspaceBed, WorkspaceRoom } from "@/lib/types";
import { BED_STATUS_STYLE, WORKER_STATUS_STYLE, cx } from "@/lib/ui-styles";
import { AssignWorkerForm } from "./forms/assign-worker-form";
import { BedStatusForm } from "./forms/bed-status-form";
import { ReportAlertForm } from "./forms/report-alert-form";
import { TransferCheckoutForm, type TransferSubject } from "./forms/transfer-checkout-form";
import { Modal } from "./modal";
import { Badge, EmptyState, Icon3d, PeepAvatar } from "./ui";
import { useCan } from "./viewer";

interface CampWorkspaceProps {
  camp: { id: string; name: string; timezone: string };
  rooms: WorkspaceRoom[];
  workers: WorkerListItem[];
  tree: CampTreeNode[];
}

type ModalState =
  | { kind: "assign-bed"; room: WorkspaceRoom; bed: WorkspaceBed }
  | { kind: "assign-worker"; worker: WorkerListItem }
  | { kind: "transfer"; subject: TransferSubject }
  | { kind: "bed-status"; room: WorkspaceRoom; bed: WorkspaceBed }
  | { kind: "report"; room: WorkspaceRoom; bed: WorkspaceBed }
  | null;

type BedFilter = BedStatus | "all";
type DirectoryScope = "camp" | "unassigned" | "all";

export function CampWorkspace({ camp, rooms, workers, tree }: CampWorkspaceProps) {
  const [modal, setModal] = useState<ModalState>(null);
  const [bedFilter, setBedFilter] = useState<BedFilter>("all");
  const close = () => setModal(null);
  const { locale, t } = useI18n();
  const canMove = useCan("workers.move", camp.id);
  const canBedStatus = useCan("beds.status", camp.id);
  const canReport = useCan("alerts.create", camp.id);

  const counts = useMemo(() => {
    const c: Record<BedFilter, number> = { all: 0, available: 0, occupied: 0, maintenance: 0, reserved: 0 };
    for (const room of rooms)
      for (const bed of room.beds) {
        c.all += 1;
        c[bed.status] += 1;
      }
    return c;
  }, [rooms]);

  const visibleRooms = useMemo(
    () =>
      rooms
        .map((room) => ({ room, beds: bedFilter === "all" ? room.beds : room.beds.filter((b) => b.status === bedFilter) }))
        .filter(({ beds }) => beds.length > 0),
    [rooms, bedFilter],
  );

  function onBedClick(room: WorkspaceRoom, bed: WorkspaceBed) {
    if (bed.status === "available" && canMove) setModal({ kind: "assign-bed", room, bed });
    else if (bed.status === "available" && canBedStatus) setModal({ kind: "bed-status", room, bed });
    else if (bed.status === "available") return;
    else if (bed.status === "occupied" && bed.occupant) {
      if (!canMove) return;
      setModal({
        kind: "transfer",
        subject: {
          id: bed.occupant.id,
          fullName: bed.occupant.fullName,
          employeeCode: bed.occupant.employeeCode,
          department: bed.occupant.department,
          role: bed.occupant.role,
          campName: camp.name,
          campTimezone: camp.timezone,
          bedCode: bed.bedCode,
          checkInAt: bed.occupant.checkInAt,
        },
      });
    } else if (canBedStatus) setModal({ kind: "bed-status", room, bed });
    else if (canReport) setModal({ kind: "report", room, bed });
  }

  function openTransferForWorker(w: WorkerListItem) {
    setModal({
      kind: "transfer",
      subject: {
        id: w.id,
        fullName: w.fullName,
        employeeCode: w.employeeCode,
        department: w.department,
        role: w.role,
        campName: w.currentCampName,
        campTimezone: w.currentCampTimezone,
        bedCode: w.currentBedCode,
        checkInAt: w.checkInAt,
      },
    });
  }

  const floors = Array.from(new Set(visibleRooms.map(({ room }) => room.floor))).sort((a, b) => a - b);

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
      {/* Bed grid */}
      <section aria-label="Rooms and beds" className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Icon3d name="key" size={30} /> {t("camp.roomsAndBeds")}
          </h2>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={t("camp.filterBeds")}>
            {(["all", ...BED_STATUSES] as const).map((f) => (
              <button
                key={f}
                type="button"
                role="tab"
                aria-selected={bedFilter === f}
                onClick={() => setBedFilter(f)}
                className={cx(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset transition",
                  bedFilter === f ? "bg-ink text-canvas ring-ink" : "bg-white text-stone-600 ring-stone-200 hover:bg-stone-50",
                )}
              >
                {f !== "all" ? <span className={cx("size-2 rounded-full", BED_STATUS_STYLE[f].dot)} /> : null}
                {f === "all" ? t("common.all") : t(`bedStatus.${f}` as const)}
                <span className="tabular opacity-70">{counts[f]}</span>
              </button>
            ))}
          </div>
        </div>

        {visibleRooms.length === 0 ? (
          <div className="card">
            <EmptyState
              illustration="no-data"
              title={rooms.length === 0 ? t("camp.noRooms") : t("camp.noBedsForFilter")}
              description={rooms.length === 0 ? t("camp.noRoomsHint") : t("camp.tryOtherFilter")}
            />
          </div>
        ) : (
          <div className="space-y-6">
            {floors.map((floor) => (
              <div key={floor}>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-stone-500">{t("camp.floor", { n: floor })}</h3>
                <div className="grid gap-4 md:grid-cols-2">
                  {visibleRooms
                    .filter(({ room }) => room.floor === floor)
                    .map(({ room, beds }) => {
                      const occupied = room.beds.filter((b) => b.status === "occupied").length;
                      return (
                        <article key={room.id} className={cx("card p-4", room.status === "maintenance" && "border-amber-300")}>
                          <header className="mb-3 flex items-start justify-between gap-2">
                            <div>
                              <h4 className="text-base font-bold">
                                {t("common.room")} {room.roomNumber}
                              </h4>
                              <p className="text-xs text-stone-500">
                                {room.roomType} · {t("camp.occupiedOf", { n: occupied, total: room.beds.length })}
                              </p>
                            </div>
                            {room.status === "maintenance" ? (
                              <Badge className="bg-amber-100 text-amber-800 ring-amber-600/20">
                                <Icon3d name="tool" size={14} /> {t("camp.roomMaintenance")}
                              </Badge>
                            ) : null}
                          </header>
                          <div className="grid grid-cols-2 gap-2">
                            {beds.map((bed) => (
                              <BedTile key={bed.id} bed={bed} timezone={camp.timezone} t={t} locale={locale} onClick={() => onBedClick(room, bed)} />
                            ))}
                          </div>
                        </article>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Workers directory */}
      <WorkersDirectory
        workers={workers}
        campId={camp.id}
        canMove={canMove}
        onAssign={(w) => setModal({ kind: "assign-worker", worker: w })}
        onTransfer={openTransferForWorker}
      />

      {/* Modals */}
      <Modal
        open={modal?.kind === "assign-bed"}
        onClose={close}
        title={modal?.kind === "assign-bed" ? t("camp.assignBed", { bed: modal.bed.bedCode }) : ""}
        description={modal?.kind === "assign-bed" ? `${t("common.room")} ${modal.room.roomNumber} · ${camp.name}` : undefined}
        icon="boy"
        size="lg"
      >
        {modal?.kind === "assign-bed" ? (
          <div className="space-y-4">
            <AssignWorkerForm
              tree={tree}
              workers={workers}
              initial={{ campId: camp.id, roomId: modal.room.id, bedId: modal.bed.id }}
              lockBed
              onDone={close}
              onCancel={close}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3 text-sm">
              <span className="text-stone-500">{t("camp.bedNotUsable")}</span>
              <span className="flex gap-2">
                <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setModal({ kind: "bed-status", room: modal.room, bed: modal.bed })}>
                  {t("camp.changeBedStatus")}
                </button>
                <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setModal({ kind: "report", room: modal.room, bed: modal.bed })}>
                  {t("camp.reportRepair")}
                </button>
              </span>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={modal?.kind === "assign-worker"}
        onClose={close}
        title={modal?.kind === "assign-worker" ? t("camp.assignWorker", { name: modal.worker.fullName }) : ""}
        description={t("camp.assignWorkerHint")}
        icon="boy"
        size="lg"
      >
        {modal?.kind === "assign-worker" ? (
          <AssignWorkerForm
            tree={tree}
            workers={workers}
            initial={{ workerId: modal.worker.id, campId: camp.id }}
            lockWorker
            onDone={close}
            onCancel={close}
          />
        ) : null}
      </Modal>

      <Modal open={modal?.kind === "transfer"} onClose={close} title={t("camp.transferTitle")} icon="travel" size="lg">
        {modal?.kind === "transfer" ? (
          <TransferCheckoutForm tree={tree} worker={modal.subject} defaultCampId={camp.id} onDone={close} onCancel={close} />
        ) : null}
      </Modal>

      <Modal
        open={modal?.kind === "bed-status"}
        onClose={close}
        title={modal?.kind === "bed-status" ? `${t("common.bed")} ${modal.bed.bedCode}` : ""}
        description={
          modal?.kind === "bed-status"
            ? t("camp.bedCurrently", { room: modal.room.roomNumber, status: t(`bedStatus.${modal.bed.status}` as const) })
            : undefined
        }
        icon="setting"
      >
        {modal?.kind === "bed-status" ? (
          <div className="space-y-4">
            <BedStatusForm bed={modal.bed} onDone={close} onCancel={close} />
            <div className="border-t border-stone-100 pt-3 text-right">
              <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setModal({ kind: "report", room: modal.room, bed: modal.bed })}>
                {t("camp.reportForBed")}
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={modal?.kind === "report"}
        onClose={close}
        title={t("quick.reportTitle")}
        description={modal?.kind === "report" ? `${t("common.room")} ${modal.room.roomNumber} · ${t("common.bed")} ${modal.bed.bedCode}` : undefined}
        icon="megaphone"
        size="lg"
      >
        {modal?.kind === "report" ? (
          <ReportAlertForm
            tree={tree}
            initial={{ campId: camp.id, roomId: modal.room.id, bedId: modal.bed.id }}
            onDone={close}
            onCancel={close}
          />
        ) : null}
      </Modal>
    </div>
  );
}

function BedTile({
  bed,
  timezone,
  t,
  locale,
  onClick,
}: {
  bed: WorkspaceBed;
  timezone: string;
  t: TFunction;
  locale: TimeLocale;
  onClick: () => void;
}) {
  const style = BED_STATUS_STYLE[bed.status];
  const action =
    bed.status === "available" ? t("camp.actionAssign") : bed.status === "occupied" ? t("camp.actionTransfer") : t("camp.actionStatus");
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx("group relative flex min-h-[92px] flex-col rounded-xl border p-2.5 text-start transition", style.tile)}
      title={`${bed.bedCode}: ${action}`}
      data-bed-status={bed.status}
      data-bed-id={bed.id}
    >
      <span className="flex items-center justify-between gap-1">
        <span className="font-mono text-xs font-bold text-ink">{bed.bedCode}</span>
        <span className="flex items-center gap-1">
          {bed.openAlerts > 0 ? (
            <span className="inline-flex items-center rounded-full bg-rose-600 px-1.5 text-[10px] font-bold text-snow" title={t("camp.openAlerts", { n: bed.openAlerts })}>
              {bed.openAlerts}
            </span>
          ) : null}
          <span className={cx("size-2 rounded-full", style.dot)} />
        </span>
      </span>
      {bed.status === "occupied" && bed.occupant ? (
        <span className="mt-1.5 flex items-start gap-2">
          <PeepAvatar seed={bed.occupant.employeeCode} size={30} />
          <span className="min-w-0">
            <span className="block truncate text-xs font-semibold text-ink">{bed.occupant.fullName}</span>
            <span className="block truncate text-[11px] text-stone-600">
              {bed.occupant.employeeCode} · {bed.occupant.department}
            </span>
            <span className="block truncate text-[10px] text-stone-500">
              {t("camp.in", { time: formatCampLocalTime(bed.occupant.checkInAt, timezone, { locale }) })}
            </span>
            {bed.occupant.status !== "active" ? (
              <span className="mt-0.5 inline-block rounded bg-amber-100 px-1 text-[10px] font-semibold text-amber-800">
                {t(`workerStatus.${bed.occupant.status}` as const)}
              </span>
            ) : null}
          </span>
        </span>
      ) : (
        <span className="mt-auto">
          <span className="block text-xs font-semibold text-stone-700">{t(`bedStatus.${bed.status}` as const)}</span>
          {bed.notes ? <span className="line-clamp-1 block text-[11px] text-stone-500">{bed.notes}</span> : null}
          <span className="block text-[11px] text-stone-400 opacity-0 transition group-hover:opacity-100">{action}</span>
        </span>
      )}
    </button>
  );
}

function WorkersDirectory({
  workers,
  campId,
  canMove,
  onAssign,
  onTransfer,
}: {
  workers: WorkerListItem[];
  campId: string;
  canMove: boolean;
  onAssign: (w: WorkerListItem) => void;
  onTransfer: (w: WorkerListItem) => void;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<DirectoryScope>("camp");
  const [department, setDepartment] = useState("");

  const departments = useMemo(() => Array.from(new Set(workers.map((w) => w.department))).sort(), [workers]);
  const scoped = useMemo(
    () => ({
      camp: workers.filter((w) => w.currentCampId === campId),
      unassigned: workers.filter((w) => !w.currentBedId),
      all: workers,
    }),
    [workers, campId],
  );

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scoped[scope].filter(
      (w) =>
        (!department || w.department === department) &&
        (!q || [w.fullName, w.employeeCode, w.role, w.department, w.currentBedCode ?? ""].some((v) => v.toLowerCase().includes(q))),
    );
  }, [scoped, scope, department, query]);

  return (
    <aside className="card flex max-h-[calc(100dvh-7rem)] flex-col self-start xl:sticky xl:top-20" aria-label={t("camp.directory")}>
      <div className="border-b border-stone-100 p-4">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Icon3d name="girl" size={30} /> {t("nav.workers")}
        </h2>
        <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-stone-100 p-1" role="tablist">
          {(
            [
              { key: "camp", label: t("camp.scopeCamp") },
              { key: "unassigned", label: t("camp.scopeNoBed") },
              { key: "all", label: t("common.all") },
            ] as const
          ).map((s) => (
            <button
              key={s.key}
              type="button"
              role="tab"
              aria-selected={scope === s.key}
              onClick={() => setScope(s.key)}
              className={cx(
                "rounded-lg py-1.5 text-xs font-semibold transition",
                scope === s.key ? "bg-white text-ink shadow-sm" : "text-stone-500 hover:text-ink",
              )}
            >
              {s.label} <span className="tabular opacity-60">{scoped[s.key].length}</span>
            </button>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <input
            type="search"
            className="field"
            placeholder={t("camp.searchWorkers")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t("camp.searchWorkers")}
          />
          <select className="field w-36" value={department} onChange={(e) => setDepartment(e.target.value)} aria-label={t("field.department")}>
            <option value="">{t("camp.allDepts")}</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>
      <ul className="flex-1 divide-y divide-stone-100 overflow-y-auto">
        {list.length === 0 ? (
          <li>
            <EmptyState illustration="people-search" title={t("camp.noWorkersMatch")} description={t("camp.tryOtherSearch")} className="py-6" />
          </li>
        ) : (
          list.map((w) => (
            <li key={w.id} className="flex items-center gap-3 px-4 py-3">
              <PeepAvatar seed={w.employeeCode} size={38} />
              <div className="min-w-0 flex-1">
                <Link href={`/workers/${w.id}`} className="block truncate text-sm font-semibold hover:text-brand-700">
                  {w.fullName}
                </Link>
                <p className="truncate text-xs text-stone-500">
                  {w.employeeCode} · {w.role}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  <Badge className={WORKER_STATUS_STYLE[w.status]}>{t(`workerStatus.${w.status}` as const)}</Badge>
                  {w.currentBedCode ? (
                    <Badge className="bg-sky-50 text-sky-700 ring-sky-600/20">
                      {w.currentCampId === campId ? "" : `${w.currentCampName ?? ""} · `}
                      {t("common.bed")} {w.currentBedCode}
                    </Badge>
                  ) : null}
                </div>
              </div>
              {!canMove ? null : w.currentBedId ? (
                w.currentCampId === campId ? (
                  <button type="button" className="btn-secondary px-2.5 py-1 text-xs" onClick={() => onTransfer(w)}>
                    {t("transfer.transfer")}
                  </button>
                ) : null
              ) : (
                <button type="button" className="btn-brand px-2.5 py-1 text-xs" onClick={() => onAssign(w)}>
                  {t("camp.assign")}
                </button>
              )}
            </li>
          ))
        )}
      </ul>
    </aside>
  );
}
