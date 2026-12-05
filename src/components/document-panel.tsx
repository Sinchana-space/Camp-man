"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { deleteWorkerDocument, uploadWorkerDocument } from "@/actions/worker-actions";
import { useI18n } from "@/i18n/client";
import { DOCUMENT_TYPES } from "@/lib/constants";
import { cx } from "@/lib/ui-styles";
import { Field, FormError } from "./forms/fields";
import { useToast } from "./toaster";
import { Badge, EmptyState, Spinner } from "./ui";

export interface DocumentItem {
  id: string;
  docType: (typeof DOCUMENT_TYPES)[number];
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  expiresOn: string | null;
  uploadedBy: string | null;
  createdAt: string;
}

function daysUntil(isoDate: string, todayIso: string): number {
  return Math.round((Date.parse(`${isoDate}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / 86_400_000);
}

/** ID / visa documents: list with expiry warnings, upload and delete. */
export function DocumentPanel({ workerId, documents, canWrite, today }: { workerId: string; documents: DocumentItem[]; canWrite: boolean; today: string }) {
  const { t } = useI18n();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [deleting, setDeleting] = useState<string | null>(null);

  function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const data = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await uploadWorkerDocument(data);
      if (!result.ok) return setError(result.error);
      toast.success(t("docs.uploaded"));
      formRef.current?.reset();
    });
  }

  function remove(id: string) {
    if (!window.confirm(t("docs.confirmDelete"))) return;
    setDeleting(id);
    startTransition(async () => {
      const result = await deleteWorkerDocument(id);
      setDeleting(null);
      if (result.ok) toast.success(t("docs.deleted"));
      else toast.error(result.error);
    });
  }

  return (
    <div className="space-y-4">
      {documents.length === 0 ? (
        <EmptyState illustration="no-data" title={t("docs.none")} description={t("docs.noneHint")} className="py-6" />
      ) : (
        <ul className="divide-y divide-stone-100">
          {documents.map((d) => {
            const left = d.expiresOn ? daysUntil(d.expiresOn, today) : null;
            return (
              <li key={d.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="grid size-10 place-items-center rounded-xl bg-stone-100 text-[10px] font-bold uppercase text-stone-600">
                  {d.mimeType === "application/pdf" ? "PDF" : "IMG"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {t(`docType.${d.docType}` as const)} · <span className="font-normal text-stone-600">{d.fileName}</span>
                  </p>
                  <p className="text-xs text-stone-500">
                    {Math.max(1, Math.round(d.sizeBytes / 1024))} KB · {d.uploadedBy ?? ""} · {d.createdAt.slice(0, 10)}
                  </p>
                </div>
                {d.expiresOn ? (
                  <Badge
                    className={cx(
                      left !== null && left < 0
                        ? "bg-rose-600 text-snow ring-rose-700/30"
                        : left !== null && left <= 30
                          ? "bg-amber-50 text-amber-800 ring-amber-600/20"
                          : "bg-stone-50 text-stone-600 ring-stone-500/20",
                    )}
                  >
                    {left !== null && left < 0 ? t("docs.expired", { date: d.expiresOn }) : t("docs.expires", { date: d.expiresOn })}
                  </Badge>
                ) : null}
                <a href={`/api/documents/${d.id}`} target="_blank" rel="noopener" className="btn-secondary px-2.5 py-1 text-xs">
                  {t("docs.view")}
                </a>
                {canWrite ? (
                  <button type="button" className="btn-ghost px-2.5 py-1 text-xs text-rose-700" disabled={pending} onClick={() => remove(d.id)}>
                    {deleting === d.id ? <Spinner /> : null}
                    {t("docs.delete")}
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {canWrite ? (
        <form ref={formRef} onSubmit={upload} className="grid gap-3 rounded-2xl bg-stone-50 p-4 ring-1 ring-stone-200 sm:grid-cols-2">
          <input type="hidden" name="workerId" value={workerId} />
          <Field label={t("docs.type")}>
            <select name="docType" className="field" defaultValue="passport" required>
              {DOCUMENT_TYPES.map((d) => (
                <option key={d} value={d}>
                  {t(`docType.${d}` as const)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("docs.expiry")}>
            <input type="date" name="expiresOn" className="field" />
          </Field>
          <div className="sm:col-span-2">
          <Field label={t("docs.file")} hint={t("docs.fileHint")}>
            <input type="file" name="file" required accept="application/pdf,image/jpeg,image/png,image/webp" className="field file:me-3 file:rounded-lg file:border-0 file:bg-stone-200 file:px-2 file:py-1 file:text-xs file:font-semibold" />
          </Field>
          </div>
          <button type="submit" className="btn-primary sm:col-span-2 sm:justify-self-end" disabled={pending}>
            {pending && !deleting ? <Spinner /> : null}
            {t("docs.upload")}
          </button>
          <div className="sm:col-span-2">
            <FormError message={error} />
          </div>
        </form>
      ) : null}
    </div>
  );
}
