"use client";

import { useState, useTransition } from "react";
import { importWorkersCsv, type ImportReport } from "@/actions/worker-actions";
import { useT } from "@/i18n/client";
import { parseCsv } from "@/lib/csv";
import { FormError } from "./forms/fields";
import { useToast } from "./toaster";
import { Spinner } from "./ui";

/** Choose a CSV, preview the first rows, then import (all-or-nothing). */
export function ImportForm() {
  const t = useT();
  const toast = useToast();
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [pending, startTransition] = useTransition();
  const preview = text ? parseCsv(text) : null;

  async function onFile(file: File | undefined) {
    setReport(null);
    setError(null);
    if (!file) return;
    if (file.size > 2_000_000) return setError(t("import.tooLarge"));
    setFileName(file.name);
    setText(await file.text());
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await importWorkersCsv(text);
      if (!result.ok) return setError(result.error);
      setReport(result.data ?? null);
      if (result.data && result.data.errors.length === 0) {
        toast.success(t("import.done", { created: result.data.created, updated: result.data.updated }));
      }
    });
  }

  return (
    <div className="space-y-5">
      <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-stone-300 bg-stone-50 px-6 py-10 text-center transition hover:border-brand-500">
        <span className="text-sm font-semibold">{fileName || t("import.choose")}</span>
        <span className="text-xs text-stone-500">{t("import.chooseHint")}</span>
        <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} />
      </label>

      {preview && preview.rows.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl ring-1 ring-stone-200">
          <p className="bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-600">{t("import.preview", { n: preview.rows.length })}</p>
          <table className="w-full text-start text-xs">
            <thead>
              <tr>
                {preview.headers.map((h) => (
                  <th key={h} className="px-3 py-2 text-start font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {preview.rows.slice(0, 5).map((row, i) => (
                <tr key={i}>
                  {preview.headers.map((h) => (
                    <td key={h} className="px-3 py-1.5">
                      {row[h]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <FormError message={error} />
      {report && report.errors.length > 0 ? (
        <div className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-800 ring-1 ring-rose-600/20" role="alert">
          <p className="font-semibold">{t("import.rowErrors", { n: report.errors.length })}</p>
          <ul className="mt-2 max-h-48 list-disc space-y-1 overflow-y-auto ps-5">
            {report.errors.slice(0, 50).map((e) => (
              <li key={`${e.line}-${e.message}`}>{t("import.line", { line: e.line, message: e.message })}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {report && report.errors.length === 0 ? (
        <p className="rounded-2xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-600/20" role="status">
          {t("import.done", { created: report.created, updated: report.updated })}
        </p>
      ) : null}

      <button type="button" className="btn-brand" disabled={!text || pending} onClick={submit}>
        {pending ? <Spinner /> : null}
        {t("import.submit")}
      </button>
    </div>
  );
}
