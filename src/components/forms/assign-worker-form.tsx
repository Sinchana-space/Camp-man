"use client";

import { useMemo, useState, useTransition, type FormEvent } from "react";
import { assignWorkerToBed } from "@/actions/camp-actions";
import { useT } from "@/i18n/client";
import type { CampTreeNode, WorkerListItem } from "@/lib/types";
import { WORKER_STATUS_STYLE, cx } from "@/lib/ui-styles";
import { Badge, PeepAvatar } from "../ui";
import { useToast } from "../toaster";
import { CascadingBedPicker, FieldGroup, FormActions, FormError, type BedSelection } from "./fields";

interface AssignWorkerFormProps {
  tree: CampTreeNode[];
  workers: WorkerListItem[];
  initial?: Partial<BedSelection> & { workerId?: string };
  lockBed?: boolean;
  lockCamp?: boolean;
  lockWorker?: boolean;
  onDone: () => void;
  onCancel: () => void;
}

export function AssignWorkerForm({ tree, workers, initial, lockBed, lockCamp, lockWorker, onDone, onCancel }: AssignWorkerFormProps) {
  const toast = useToast();
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [workerId, setWorkerId] = useState(initial?.workerId ?? "");
  const [target, setTarget] = useState<BedSelection>({
    campId: initial?.campId ?? "",
    roomId: initial?.roomId ?? "",
    bedId: initial?.bedId ?? "",
  });

  // Workers waiting for a bed come first; former residents (re-hires) after them.
  const eligible = useMemo(() => {
    const rank = (status: string) => (status === "active" ? 0 : status === "on_leave" ? 1 : 2);
    return workers.filter((w) => !w.currentBedId).sort((a, b) => rank(a.status) - rank(b.status) || a.fullName.localeCompare(b.fullName));
  }, [workers]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return eligible;
    return eligible.filter((w) =>
      [w.fullName, w.employeeCode, w.department, w.role].some((v) => v.toLowerCase().includes(q)),
    );
  }, [eligible, query]);
  const selected = workers.find((w) => w.id === workerId);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!workerId) return setError(t("assign.chooseWorker"));
    if (!target.campId || !target.roomId || !target.bedId) return setError(t("assign.chooseBed"));
    startTransition(async () => {
      const result = await assignWorkerToBed({ workerId, ...target });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(t("toast.checkedIn", { name: selected?.fullName ?? "" }));
      onDone();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {lockWorker && selected ? (
        <div className="flex items-center gap-3 rounded-2xl bg-stone-50 p-3 ring-1 ring-stone-200">
          <PeepAvatar seed={selected.employeeCode} size={44} />
          <div>
            <p className="font-semibold">{selected.fullName}</p>
            <p className="text-xs text-stone-500">
              {selected.employeeCode} · {selected.department} · {selected.role}
            </p>
          </div>
        </div>
      ) : (
        <FieldGroup label={t("assign.workerLabel", { n: eligible.length })}>
          <input
            type="search"
            className="field mb-2"
            placeholder={t("assign.searchPlaceholder")}
            aria-label={t("assign.searchPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="max-h-56 space-y-1 overflow-y-auto rounded-2xl border border-stone-200 p-1.5" role="radiogroup">
            {filtered.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-stone-500">{t("assign.noMatch")}</p>
            ) : (
              filtered.map((w) => (
                <button
                  type="button"
                  key={w.id}
                  role="radio"
                  aria-checked={w.id === workerId}
                  onClick={() => setWorkerId(w.id)}
                  className={cx(
                    "flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-start transition",
                    w.id === workerId ? "bg-brand-50 ring-2 ring-brand-500" : "hover:bg-stone-50",
                  )}
                >
                  <PeepAvatar seed={w.employeeCode} size={34} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{w.fullName}</span>
                    <span className="block truncate text-xs text-stone-500">
                      {w.employeeCode} · {w.department} · {w.role}
                    </span>
                  </span>
                  <Badge className={WORKER_STATUS_STYLE[w.status]}>{t(`workerStatus.${w.status}` as const)}</Badge>
                </button>
              ))
            )}
          </div>
        </FieldGroup>
      )}

      <CascadingBedPicker tree={tree} value={target} onChange={setTarget} mode="assign" lockCamp={lockCamp} lockAll={lockBed} />

      <FormError message={error} />
      <FormActions pending={pending} submitLabel={t("assign.submit")} onCancel={onCancel} variant="brand" />
    </form>
  );
}
