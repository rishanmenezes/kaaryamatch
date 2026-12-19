"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  ShieldCheck,
  Upload,
} from "lucide-react";
import type { JobImportBatchSummary, JobSource } from "@/types/domain";
import {
  CANONICAL_CSV_FIELDS,
  MAX_CSV_BYTES,
  MAX_CSV_ROWS,
  buildCsvValidationReport,
  inferCsvColumnMapping,
  parseCsvText,
  validateCsvImportRows,
  type CanonicalCsvFieldKey,
  type CsvColumnMapping,
  type CsvImportValidationSummary,
} from "@/lib/intelligence/csv-import";
import {
  formatDateTimeIST,
  importBatchStatusLabels,
} from "@/lib/formatters";
import {
  commitCsvImportBatchAction,
  createCsvImportBatchAction,
} from "@/app/admin/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

interface CsvImportWorkspaceProps {
  sources: JobSource[];
  companies: Array<{ id: string; name: string }>;
  batches: JobImportBatchSummary[];
}

export function CsvImportWorkspace({
  sources,
  companies,
  batches,
}: CsvImportWorkspaceProps) {
  const router = useRouter();
  const [fileName, setFileName] = React.useState("");
  const [fileSizeBytes, setFileSizeBytes] = React.useState(0);
  const [sourceId, setSourceId] = React.useState(sources[0]?.id ?? "");
  const [headers, setHeaders] = React.useState<string[]>([]);
  const [parsedRows, setParsedRows] = React.useState<
    Array<{ rowNumber: number; data: Record<string, string> }>
  >([]);
  const [truncated, setTruncated] = React.useState(false);
  const [mapping, setMapping] = React.useState<CsvColumnMapping>({});
  const [preview, setPreview] =
    React.useState<CsvImportValidationSummary | null>(null);
  const [savedBatchId, setSavedBatchId] = React.useState<string | null>(null);
  const [includeDuplicates, setIncludeDuplicates] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setSuccess(null);
    setSavedBatchId(null);

    if (file.size > MAX_CSV_BYTES) {
      setError(`CSV exceeds the 5 MB safety limit (${Math.round(file.size / 1024 / 1024)} MB).`);
      return;
    }

    setBusy("parse");
    // Yield to browser paint before parsing large CSVs so UI remains responsive.
    await new Promise((r) => setTimeout(r, 0));

    try {
      const text = await file.text();
      const result = parseCsvText(text, { maxRows: MAX_CSV_ROWS });
      if (result.headers.length === 0) {
        setError("The uploaded CSV appears empty.");
        setBusy(null);
        return;
      }

      const inferred = inferCsvColumnMapping(result.headers);
      setFileName(file.name);
      setFileSizeBytes(file.size);
      setHeaders(result.headers);
      setParsedRows(result.rows);
      setTruncated(result.truncated);
      setMapping(inferred);

      const initialValidation = validateCsvImportRows(
        result.rows,
        inferred,
        companies,
        []
      );
      setPreview(initialValidation);
    } catch {
      setError("Could not parse CSV file. Ensure it is UTF-8 encoded.");
    } finally {
      setBusy(null);
    }
  }

  function updateMapping(field: CanonicalCsvFieldKey, headerCol: string) {
    const next: CsvColumnMapping = { ...mapping };
    if (headerCol) next[field] = headerCol;
    else delete next[field];
    setMapping(next);
    setSavedBatchId(null);
    if (parsedRows.length > 0) {
      setPreview(validateCsvImportRows(parsedRows, next, companies, []));
    }
  }

  function downloadValidationReport() {
    if (!preview) return;
    const csv = buildCsvValidationReport(preview.rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `validation-report-${fileName || "import.csv"}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function handleValidateOnServer() {
    if (parsedRows.length === 0) return;
    setBusy("validate");
    setError(null);
    setSuccess(null);

    const res = await createCsvImportBatchAction({
      fileName,
      fileSizeBytes,
      sourceId: sourceId || null,
      columnMapping: mapping,
      parsedRows,
    });

    setBusy(null);
    if (!res.ok || !res.data) {
      setError(res.error ?? "Server validation failed.");
      return;
    }

    setSavedBatchId(res.data.batchId);
    setSuccess(
      `Batch saved for review: ${res.data.summary.validRows} valid, ${res.data.summary.invalidRows} invalid, ${res.data.summary.duplicateRows} potential duplicate(s), ${res.data.summary.unknownCompanyRows} unknown company row(s).`
    );
    router.refresh();
  }

  async function handleCommit(batchId: string) {
    setBusy(`commit-${batchId}`);
    setError(null);
    setSuccess(null);

    const res = await commitCsvImportBatchAction({
      batchId,
      includeDuplicatesAsFlagged: includeDuplicates,
    });

    setBusy(null);
    if (!res.ok || !res.data) {
      setError(res.error ?? "Import commit failed.");
      return;
    }

    setSavedBatchId(null);
    setSuccess(
      `Imported ${res.data.importedCount} row(s) as private pending-review intake records (${res.data.skippedCount} skipped). Zero listings were published automatically.`
    );
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2.5 rounded-lg border border-border bg-surface p-4 text-xs text-foreground-muted">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
        <p>
          All CSV imports enter KaaryaMatch strictly as{" "}
          <strong className="text-foreground">pending-review intake records</strong>{" "}
          and are <strong className="text-foreground">never</strong> published
          automatically. Spreadsheet formulas are neutralized, and unsafe URLs
          are rejected. Limits: 5 MB / {MAX_CSV_ROWS} rows per batch.
        </p>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-danger-border bg-danger-soft px-4 py-3 text-xs text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {success ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-md border border-accent-border bg-accent-soft px-4 py-3 text-xs text-accent"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{success}</span>
        </div>
      ) : null}

      {/* Upload & Source Selection */}
      <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="csv-upload">Upload CSV file *</Label>
            <div className="flex items-center gap-2">
              <input
                id="csv-upload"
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="block h-10 w-full rounded-md border border-border-strong bg-surface px-2 py-1 text-xs text-foreground file:mr-3 file:cursor-pointer file:rounded file:border-0 file:bg-surface-muted file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-foreground hover:file:bg-muted"
              />
            </div>
            {fileName ? (
              <p className="text-[11px] text-foreground-subtle">
                Loaded <span className="font-mono">{fileName}</span> (
                {parsedRows.length} row{parsedRows.length === 1 ? "" : "s"}
                {truncated ? `, truncated at ${MAX_CSV_ROWS}` : ""})
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="csv-source">Discovery source for this batch</Label>
            <select
              id="csv-source"
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              className="h-10 w-full cursor-pointer rounded-md border border-border-strong bg-surface px-3 text-sm text-foreground"
            >
              <option value="">— No single source —</option>
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Column Mapping */}
        {headers.length > 0 ? (
          <div className="mt-6 border-t border-border pt-5">
            <h2 className="text-sm font-semibold text-foreground">
              Map CSV columns to canonical fields
            </h2>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {CANONICAL_CSV_FIELDS.map((field) => (
                <div key={field.key} className="space-y-1">
                  <Label htmlFor={`map-${field.key}`} className="text-xs">
                    {field.label}
                    {field.required ? " *" : ""}
                  </Label>
                  <select
                    id={`map-${field.key}`}
                    value={mapping[field.key] ?? ""}
                    onChange={(e) => updateMapping(field.key, e.target.value)}
                    className="h-9 w-full cursor-pointer rounded-md border border-border-strong bg-surface px-2.5 text-xs text-foreground"
                  >
                    <option value="">— Ignore —</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Live Preview Summary */}
        {preview ? (
          <div className="mt-6 space-y-4 border-t border-border pt-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div className="rounded-md border border-border bg-surface-muted/50 p-3">
                <p className="text-[11px] text-foreground-subtle">Total rows</p>
                <p className="text-lg font-semibold tabular-nums">{preview.totalRows}</p>
              </div>
              <div className="rounded-md border border-border bg-surface-muted/50 p-3">
                <p className="text-[11px] text-foreground-subtle">Valid</p>
                <p className="text-lg font-semibold tabular-nums text-accent">
                  {preview.validRows}
                </p>
              </div>
              <div className="rounded-md border border-border bg-surface-muted/50 p-3">
                <p className="text-[11px] text-foreground-subtle">Invalid</p>
                <p className="text-lg font-semibold tabular-nums text-danger">
                  {preview.invalidRows}
                </p>
              </div>
              <div className="rounded-md border border-border bg-surface-muted/50 p-3">
                <p className="text-[11px] text-foreground-subtle">In-file duplicates</p>
                <p className="text-lg font-semibold tabular-nums text-warning">
                  {preview.duplicateRows}
                </p>
              </div>
              <div className="rounded-md border border-border bg-surface-muted/50 p-3">
                <p className="text-[11px] text-foreground-subtle">Unknown companies</p>
                <p className="text-lg font-semibold tabular-nums">
                  {preview.unknownCompanyRows}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-muted/60 text-[11px] uppercase tracking-wider text-foreground-subtle">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Row</th>
                    <th className="px-3 py-2 font-semibold">Title</th>
                    <th className="px-3 py-2 font-semibold">Company</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                    <th className="px-3 py-2 font-semibold">Issues</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {preview.rows.slice(0, 25).map((r) => (
                    <tr key={r.rowNumber}>
                      <td className="px-3 py-2 tabular-nums text-foreground-subtle">
                        {r.rowNumber}
                      </td>
                      <td className="px-3 py-2 text-foreground">
                        {r.mappedData.title || "—"}
                      </td>
                      <td className="px-3 py-2">
                        <span>{r.mappedData.companyName || "—"}</span>
                        {r.unknownCompany ? (
                          <Badge variant="outline" className="ml-1.5 text-[10px]">
                            Unknown
                          </Badge>
                        ) : null}
                      </td>
                      <td className="px-3 py-2">
                        {r.validationErrors.length > 0 ? (
                          <Badge variant="danger">Invalid</Badge>
                        ) : r.duplicateMatches.length > 0 ? (
                          <Badge variant="warning">Duplicate</Badge>
                        ) : (
                          <Badge variant="accent">Ready</Badge>
                        )}
                      </td>
                      <td className="px-3 py-2 text-foreground-muted">
                        {[
                          ...r.validationErrors,
                          ...r.duplicateMatches.flatMap((m) => m.reasons),
                        ].join("; ") || "OK"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={downloadValidationReport}
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download error report (CSV)</span>
              </Button>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-foreground-muted">
                  <Checkbox
                    checked={includeDuplicates}
                    onCheckedChange={(v) => setIncludeDuplicates(v === true)}
                  />
                  <span>Also import duplicate rows as flagged intake</span>
                </label>

                <Button
                  type="button"
                  variant="outline"
                  disabled={busy !== null}
                  onClick={handleValidateOnServer}
                >
                  {busy === "validate" ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>Save preview & run DB duplicate check</span>
                </Button>

                {savedBatchId ? (
                  <Button
                    type="button"
                    variant="accent"
                    disabled={busy !== null}
                    onClick={() => handleCommit(savedBatchId)}
                  >
                    {busy === `commit-${savedBatchId}` ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>Confirm import to Intake Queue</span>
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </section>

      {/* Import Batch History */}
      <section className="overflow-hidden rounded-lg border border-border bg-surface">
        <div className="border-b border-border px-5 py-3.5">
          <h2 className="text-sm font-semibold text-foreground">
            Import batch history ({batches.length})
          </h2>
        </div>

        {batches.length === 0 ? (
          <div className="p-8 text-center text-xs text-foreground-subtle">
            No CSV import batches uploaded yet.
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {batches.map((b) => (
              <li
                key={b.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-mono text-xs font-medium text-foreground">
                      {b.fileName}
                    </span>
                    <Badge
                      variant={
                        b.status === "completed"
                          ? "accent"
                          : b.status === "failed"
                            ? "danger"
                            : "warning"
                      }
                    >
                      {importBatchStatusLabels[b.status]}
                    </Badge>
                  </div>
                  <p className="text-xs tabular-nums text-foreground-muted">
                    {b.totalRows} rows · {b.validRows} valid · {b.invalidRows}{" "}
                    invalid · {b.duplicateRows} dup · {b.unknownCompanyRows}{" "}
                    unknown co · {b.importedRows} imported ·{" "}
                    {formatDateTimeIST(b.createdAt)}
                  </p>
                </div>

                {b.status === "previewed" ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="accent"
                    disabled={busy !== null}
                    onClick={() => handleCommit(b.id)}
                  >
                    Commit to Intake
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
