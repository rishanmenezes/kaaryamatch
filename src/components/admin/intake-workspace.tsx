"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  CheckCircle2,
  CopyCheck,
  ExternalLink,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import type {
  DuplicateAuditEvent,
  DuplicateDecisionType,
  DuplicateMatchCandidate,
  EmploymentType,
  JobIntakeRecord,
  Location,
  WorkMode,
} from "@/types/domain";
import type { AdminReferenceBundle } from "@/lib/repositories/admin-repository";
import type { ExtractionExecutionResult } from "@/lib/intelligence/extraction-engine";
import { evaluateIntakeSourcePolicy } from "@/lib/intelligence/source-governance";
import { EMPLOYMENT_TYPES, WORK_MODES } from "@/lib/filters";
import {
  duplicateDecisionLabels,
  employmentTypeLabels,
  formatDateTimeIST,
  geoEligibilityLabels,
  intakeStatusLabels,
  redistributionStatusLabels,
  statusLabels,
  workModeLabels,
} from "@/lib/formatters";
import {
  archiveIntakeRecordAction,
  convertIntakeToDraftOpportunityAction,
  createQuickCompanyAction,
  createQuickLocationAction,
  deleteIntakeRecordAction,
  resolveIntakeDuplicateAction,
  runIntakeExtractionAction,
  saveIntakeRecordAction,
} from "@/app/admin/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AppSelect } from "@/components/ui/select";

interface IntakeWorkspaceProps {
  reference: AdminReferenceBundle;
  initialRecords: JobIntakeRecord[];
  auditEvents: DuplicateAuditEvent[];
  aiProviderLabel: string;
  initialStatusFilter: string;
}

const INTAKE_FILTER_TABS = [
  { id: "all", label: "All" },
  { id: "draft_intake", label: "Saved" },
  { id: "duplicate_flagged", label: "Duplicates" },
  { id: "converted", label: "Posted" },
  { id: "attached_source", label: "Attached" },
  { id: "archived", label: "Archived" },
] as const;

export function IntakeWorkspace({
  reference,
  initialRecords,
  auditEvents,
  aiProviderLabel,
  initialStatusFilter,
}: IntakeWorkspaceProps) {
  const router = useRouter();
  const [companies, setCompanies] = React.useState(reference.companies);
  const [locations, setLocations] = React.useState(reference.locations);

  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState("");
  const [companyId, setCompanyId] = React.useState("");
  const [proposedCompanyName, setProposedCompanyName] = React.useState("");
  const [sourceId, setSourceId] = React.useState(reference.sources[0]?.id ?? "");
  const [sourceUrl, setSourceUrl] = React.useState("");
  const [officialApplicationUrl, setOfficialApplicationUrl] = React.useState("");
  const [externalJobId, setExternalJobId] = React.useState("");
  const [employmentType, setEmploymentType] = React.useState<EmploymentType | "">("");
  const [workMode, setWorkMode] = React.useState<WorkMode | "">("");
  const [locationText, setLocationText] = React.useState("");
  const [locationIds, setLocationIds] = React.useState<string[]>([]);
  const [rawDescription, setRawDescription] = React.useState("");
  const [adminNotes, setAdminNotes] = React.useState("");

  // Quick company creation inline
  const [showNewCompany, setShowNewCompany] = React.useState(false);
  const [newCompName, setNewCompName] = React.useState("");
  const [newCompIndustry, setNewCompIndustry] = React.useState("");
  const [newCompCity, setNewCompCity] = React.useState("Bengaluru");
  const [newCompState, setNewCompState] = React.useState("Karnataka");

  // Quick location creation inline
  const [showNewLocation, setShowNewLocation] = React.useState(false);
  const [newLocCity, setNewLocCity] = React.useState("");
  const [newLocState, setNewLocState] = React.useState("");
  const [newLocRegion, setNewLocRegion] = React.useState("East");

  // Extraction & review state
  const [extractionResult, setExtractionResult] =
    React.useState<ExtractionExecutionResult | null>(null);
  const [extractedSnapshot, setExtractedSnapshot] = React.useState<
    JobIntakeRecord["extractedPayload"]
  >(null);
  const [evidenceMap, setEvidenceMap] = React.useState<
    JobIntakeRecord["evidenceMap"]
  >(null);
  const [confirmFields, setConfirmFields] = React.useState<string[]>([]);
  const [duplicates, setDuplicates] = React.useState<DuplicateMatchCandidate[]>([]);
  const [intakeWarnings, setIntakeWarnings] = React.useState<string[]>([]);
  const [decisionReason, setDecisionReason] = React.useState("");

  // Conversion preview
  const [editingStatus, setEditingStatus] = React.useState<JobIntakeRecord["intakeStatus"] | null>(null);
  const [convertSummary, setConvertSummary] = React.useState("");

  const [busy, setBusy] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<{
    id: string;
    title: string;
  } | null>(null);
  const convertingRef = React.useRef(false);
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});
  const [success, setSuccess] = React.useState<string | null>(null);
  const alertRef = React.useRef<HTMLDivElement | null>(null);

  const clearFieldError = React.useCallback((key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  React.useEffect(() => {
    if (error) {
      alertRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [error]);

  const selectedSource = reference.sources.find((s) => s.id === sourceId) ?? null;
  const sourcePolicy = evaluateIntakeSourcePolicy(
    selectedSource?.sourceCategory,
    selectedSource?.redistributionStatus
  );

  function loadRecordIntoEditor(record: JobIntakeRecord) {
    setEditingId(record.id);
    setEditingStatus(record.intakeStatus);
    setTitle(record.title ?? "");
    setCompanyId(record.companyId ?? "");
    setProposedCompanyName(record.proposedCompanyName ?? "");
    setSourceId(record.sourceId ?? reference.sources[0]?.id ?? "");
    setSourceUrl(record.sourceUrl ?? "");
    setOfficialApplicationUrl(record.officialApplicationUrl ?? "");
    setExternalJobId(record.externalJobId ?? "");
    setEmploymentType(record.employmentType ?? "");
    setWorkMode(record.workMode ?? "");
    setLocationText(record.locationText ?? "");
    setLocationIds(record.locationIds ?? []);
    setRawDescription(record.rawDescription ?? "");
    setAdminNotes(record.adminNotes ?? "");
    setExtractedSnapshot(record.extractedPayload);
    setEvidenceMap(record.evidenceMap);
    setConfirmFields(record.confirmationFields ?? []);
    setDuplicates(record.duplicateMatches ?? []);
    setExtractionResult(null);

    const pos = record.extractedPayload?.position as
      | { summary?: string | null }
      | undefined;
    setConvertSummary(pos?.summary ?? "");
    setError(null);
    setSuccess(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function clearEditor() {
    setEditingId(null);
    setTitle("");
    setCompanyId("");
    setProposedCompanyName("");
    setSourceId(reference.sources[0]?.id ?? "");
    setSourceUrl("");
    setOfficialApplicationUrl("");
    setExternalJobId("");
    setEmploymentType("");
    setWorkMode("");
    setLocationText("");
    setLocationIds([]);
    setRawDescription("");
    setAdminNotes("");
    setExtractedSnapshot(null);
    setEvidenceMap(null);
    setConfirmFields([]);
    setDuplicates([]);
    setIntakeWarnings([]);
    setExtractionResult(null);
    setEditingStatus(null);
    setConvertSummary("");
    setError(null);
    setFieldErrors({});
    setSuccess(null);
  }

  function buildFormPayload() {
    return {
      id: editingId,
      title: title || null,
      companyId: companyId || null,
      proposedCompanyName: proposedCompanyName || null,
      sourceId: sourceId || null,
      sourceUrl: sourceUrl || null,
      officialApplicationUrl: officialApplicationUrl || null,
      externalJobId: externalJobId || null,
      employmentType: employmentType || null,
      workMode: workMode || null,
      locationText: locationText || null,
      locationIds,
      rawDescription,
      adminNotes: adminNotes || null,
    };
  }

  async function handleQuickCreateCompany() {
    if (!newCompName.trim()) return;
    setBusy("company");
    setError(null);
    const res = await createQuickCompanyAction({
      name: newCompName.trim(),
      industry: newCompIndustry.trim() || "General",
      headquartersCity: newCompCity.trim() || "Bengaluru",
      headquartersState: newCompState.trim() || "Karnataka",
    });
    setBusy(null);
    if (!res.ok || !res.data) {
      setError(res.error ?? "Could not create company.");
      return;
    }
    setCompanies((prev) =>
      [...prev, { id: res.data!.id, name: res.data!.name, slug: res.data!.slug }].sort(
        (a, b) => a.name.localeCompare(b.name)
      )
    );
    setCompanyId(res.data.id);
    setProposedCompanyName(res.data.name);
    setShowNewCompany(false);
    setNewCompName("");
    setNewCompIndustry("");
    setSuccess(`Company "${res.data.name}" created and selected.`);
  }

  async function handleQuickCreateLocation() {
    if (!newLocCity.trim() || !newLocState.trim() || !newLocRegion.trim()) return;
    setBusy("location");
    setError(null);
    const res = await createQuickLocationAction({
      city: newLocCity.trim(),
      state: newLocState.trim(),
      region: newLocRegion.trim(),
    });
    setBusy(null);
    if (!res.ok || !res.data) {
      setError(res.error ?? "Could not create location.");
      return;
    }
    setLocations((prev) =>
      [...prev, {
        id: res.data!.id,
        city: res.data!.city,
        slug: res.data!.slug,
        state: newLocState.trim(),
        country: "IN" as const,
        region: newLocRegion.trim() as Location["region"],
        isRemoteProxy: false,
      }].sort(
        (a, b) => a.city.localeCompare(b.city)
      )
    );
    setLocationIds((prev) => [...prev, res.data!.id]);
    setShowNewLocation(false);
    setNewLocCity("");
    setNewLocState("");
    setNewLocRegion("East");
    setSuccess(`Location "${res.data.city}" created and selected.`);
  }

  async function handleSaveIntake() {
    setBusy("save");
    setError(null);
    setFieldErrors({});
    setSuccess(null);
    const res = await saveIntakeRecordAction(buildFormPayload());
    setBusy(null);
    if (!res.ok || !res.data) {
      setFieldErrors(res.fieldErrors ?? {});
      setError(res.error ?? "Unable to save intake record.");
      return;
    }
    setEditingId(res.data.id);
    setDuplicates(res.data.duplicateMatches);
    setSuccess(
      res.data.duplicateMatches.length > 0
        ? `Saved privately. ${res.data.duplicateMatches.length} potential duplicate(s) detected — check before posting.`
        : "Intake record saved privately."
    );
    router.refresh();
  }

  async function handleRunExtraction() {
    setBusy("extract");
    setError(null);
    setFieldErrors({});
    setSuccess(null);
    const res = await runIntakeExtractionAction(buildFormPayload());
    setBusy(null);
    if (!res.ok || !res.data) {
      setFieldErrors(res.fieldErrors ?? {});
      setError(res.error ?? "Extraction failed.");
      return;
    }

    const { intakeId, extraction, duplicateMatches, intakeDuplicateWarnings } = res.data;
    setEditingId(intakeId);
    setEditingStatus(
      duplicateMatches.length > 0 || intakeDuplicateWarnings.length > 0
        ? "duplicate_flagged"
        : "awaiting_review"
    );
    setExtractionResult(extraction);
    setExtractedSnapshot(extraction.data as unknown as Record<string, unknown>);
    setEvidenceMap(extraction.data.evidence);
    setConfirmFields(extraction.data.fieldsNeedingConfirmation);
    setDuplicates(duplicateMatches);
    setIntakeWarnings(intakeDuplicateWarnings);

    // Populate empty fields ONLY (never overwrite manual admin entries)
    if (!title && extraction.data.position.title) {
      setTitle(extraction.data.position.title);
    }
    if (!proposedCompanyName && extraction.data.company.name) {
      setProposedCompanyName(extraction.data.company.name);
    }
    if (!employmentType && extraction.data.position.employmentType) {
      setEmploymentType(extraction.data.position.employmentType);
    }
    if (!workMode && extraction.data.location.workArrangement) {
      setWorkMode(extraction.data.location.workArrangement);
    }
    if (!locationText && extraction.data.location.cities.length > 0) {
      setLocationText(extraction.data.location.cities.join(", "));
    }
    if (!externalJobId && extraction.data.application.externalJobId) {
      setExternalJobId(extraction.data.application.externalJobId);
    }
    if (!convertSummary && extraction.data.position.summary) {
      setConvertSummary(extraction.data.position.summary);
    }

    setSuccess(
      intakeDuplicateWarnings.length > 0
        ? `Extraction completed, with ${intakeDuplicateWarnings.length} possible duplicate intake record(s) flagged below.`
        : `Extraction completed (${extraction.mode === "ai" ? `AI-assisted · ${extraction.model}` : "Rule-based extraction"}). Double-check fields before publishing.`
    );
    router.refresh();
  }

  async function handleDuplicateDecision(
    decision: DuplicateDecisionType,
    targetOpportunityId?: string
  ) {
    if (!editingId) {
      setError("Save or extract the intake record first.");
      return;
    }
    setBusy(`dup-${decision}`);
    setError(null);
    const res = await resolveIntakeDuplicateAction({
      intakeRecordId: editingId,
      decision,
      targetOpportunityId: targetOpportunityId ?? null,
      reason: decisionReason || null,
    });
    setBusy(null);
    if (!res.ok) {
      setError(res.error ?? "Could not record duplicate decision.");
      return;
    }
    setDecisionReason("");
    setSuccess(
      `Decision logged in duplicate audit trail: ${duplicateDecisionLabels[decision]}.`
    );
    if (decision === "attach_source" || decision === "mark_unrelated") {
      setDuplicates([]);
    }
    router.refresh();
  }

  async function handleConvert(targetStatus: "draft" | "published") {
    if (convertingRef.current) return;
    if (editingStatus === "converted") {
      setError("This intake record was already converted into an opportunity.");
      return;
    }
    if (!editingId) {
      setError("Save or extract the intake record before converting.");
      return;
    }
    if (!companyId) {
      setError("Select or create a company before converting to an opportunity.");
      return;
    }
    if (!title.trim() || title.trim().length < 3) {
      setError("Enter a valid job title (minimum 3 characters).");
      return;
    }
    const finalSummary =
      convertSummary.trim().length >= 10
        ? convertSummary.trim()
        : `${title.trim()} opening recorded via verified manual curation.`;
    if (locationIds.length === 0) {
      setError("Select at least one canonical location checkbox before converting.");
      return;
    }

    convertingRef.current = true;
    setBusy(`convert-${targetStatus}`);
    setError(null);
    const res = await convertIntakeToDraftOpportunityAction({
      intakeId: editingId,
      companyId,
      title: title.trim(),
      summary: finalSummary,
      locationIds,
      employmentType: employmentType || "full_time",
      workMode: workMode || "on_site",
      targetStatus,
    });
    convertingRef.current = false;
    setBusy(null);
    if (!res.ok || !res.data) {
      setError(res.error ?? "Conversion failed.");
      return;
    }
    setEditingStatus("converted");
    router.push(`/admin/jobs/${res.data.opportunityId}/edit`);
  }

  async function handleArchive(intakeId: string) {
    setBusy(`arch-${intakeId}`);
    const res = await archiveIntakeRecordAction(intakeId);
    setBusy(null);
    if (!res.ok) {
      setError(res.error ?? "Archive failed.");
      return;
    }
    if (editingId === intakeId) clearEditor();
    router.refresh();
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setBusy(`del-${deleteTarget.id}`);
    setError(null);
    const res = await deleteIntakeRecordAction(deleteTarget.id);
    setBusy(null);
    if (!res.ok) {
      setError(res.error ?? "Delete failed.");
      setDeleteTarget(null);
      return;
    }
    if (editingId === deleteTarget.id) clearEditor();
    setDeleteTarget(null);
    router.refresh();
  }

  function toggleLocation(locId: string) {
    setLocationIds((prev) =>
      prev.includes(locId) ? prev.filter((id) => id !== locId) : [...prev, locId]
    );
  }

  const evidenceEntries = evidenceMap ? Object.entries(evidenceMap) : [];

  return (
    <div className="space-y-6">
      {/* AI Engine status pill */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3 text-xs">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />
          <span className="font-medium text-foreground">Extraction engine:</span>
          <Badge variant="outline">{aiProviderLabel}</Badge>
        </div>
        <span className="text-foreground-subtle">
          Pasted job descriptions remain private. Verify every detail before
          posting — published listings appear live immediately.
        </span>
      </div>

      {error ? (
        <div
          ref={alertRef}
          role="alert"
          className="flex items-start gap-2 rounded-md border border-danger-border bg-danger-soft px-4 py-3 text-xs text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-medium">{error}</p>
            {Object.keys(fieldErrors).length > 1 ? (
              <ul className="list-disc space-y-0.5 pl-4 text-[11px]">
                {Object.entries(fieldErrors).map(([key, msgs]) =>
                  msgs?.[0] ? <li key={key}>{msgs[0]}</li> : null
                )}
              </ul>
            ) : null}
          </div>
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

      {/* Main Intake Form */}
      <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              {editingId ? "Edit intake record" : "New intake record"}
            </h2>
            <p className="mt-0.5 text-xs text-foreground-muted">
              Save incomplete notes anytime, extract structured fields, check
              for duplicates beforehand, then publish directly to the live site.
            </p>
          </div>
          {editingId ? (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy !== null}
                onClick={() =>
                  setDeleteTarget({
                    id: editingId,
                    title: title || "Untitled intake",
                  })
                }
                className="text-danger hover:bg-danger-soft hover:text-danger"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Delete</span>
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={clearEditor}>
                Start new intake
              </Button>
            </div>
          ) : null}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="intake-title">Job title</Label>
            <Input
              id="intake-title"
              value={title}
              aria-invalid={Boolean(fieldErrors.title)}
              onChange={(e) => {
                clearFieldError("title");
                setTitle(e.target.value);
              }}
              placeholder="e.g. Graduate Engineer Trainee — Electrical"
            />
            {fieldErrors.title?.[0] ? (
              <p className="text-[11px] text-danger">{fieldErrors.title[0]}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="intake-company">Company</Label>
              <button
                type="button"
                onClick={() => setShowNewCompany((v) => !v)}
                className="inline-flex min-h-7 items-center gap-1 rounded px-1.5 text-[11px] font-medium text-accent hover:underline"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>{showNewCompany ? "Cancel" : "Create company"}</span>
              </button>
            </div>
            <AppSelect
              id="intake-company"
              value={companyId}
              onValueChange={(val) => {
                setCompanyId(val);
                const found = companies.find((c) => c.id === val);
                if (found) setProposedCompanyName(found.name);
              }}
              options={[
                { value: "", label: "— Select existing or leave blank —" },
                ...companies.map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
            {!companyId ? (
              <Input
                value={proposedCompanyName}
                onChange={(e) => setProposedCompanyName(e.target.value)}
                placeholder="Or type employer name temporarily"
                className="mt-2 h-9 text-xs"
              />
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="intake-source">Discovery source</Label>
            <AppSelect
              id="intake-source"
              value={sourceId}
              onValueChange={setSourceId}
              options={[
                { value: "", label: "— Select source —" },
                ...reference.sources.map((s) => ({
                  value: s.id,
                  label: `${s.name} (${redistributionStatusLabels[s.redistributionStatus ?? "permission_required"]})`,
                })),
              ]}
            />
            <p
              className={`text-[11px] ${
                sourcePolicy.level === "block"
                  ? "text-danger"
                  : sourcePolicy.level === "warn"
                    ? "text-warning"
                    : "text-foreground-subtle"
              }`}
            >
              {sourcePolicy.message}
            </p>
          </div>

          {showNewCompany ? (
            <div className="grid grid-cols-1 gap-3 rounded-md border border-border bg-surface-muted/60 p-4 sm:col-span-2 sm:grid-cols-4">
              <Input
                placeholder="Company name *"
                value={newCompName}
                onChange={(e) => setNewCompName(e.target.value)}
              />
              <Input
                placeholder="Industry *"
                value={newCompIndustry}
                onChange={(e) => setNewCompIndustry(e.target.value)}
              />
              <Input
                placeholder="HQ City"
                value={newCompCity}
                onChange={(e) => setNewCompCity(e.target.value)}
              />
              <div className="flex gap-2">
                <Input
                  placeholder="HQ State"
                  value={newCompState}
                  onChange={(e) => setNewCompState(e.target.value)}
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={busy !== null}
                  onClick={handleQuickCreateCompany}
                >
                  Save
                </Button>
              </div>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="intake-src-url">Original source URL (attribution)</Label>
            <Input
              id="intake-src-url"
              type="url"
              value={sourceUrl}
              aria-invalid={Boolean(fieldErrors.sourceUrl)}
              onChange={(e) => {
                clearFieldError("sourceUrl");
                setSourceUrl(e.target.value);
              }}
              placeholder="https://..."
            />
            {fieldErrors.sourceUrl?.[0] ? (
              <p className="text-[11px] text-danger">{fieldErrors.sourceUrl[0]}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="intake-app-url">
              Official employer apply URL (separate)
            </Label>
            <Input
              id="intake-app-url"
              type="url"
              value={officialApplicationUrl}
              aria-invalid={Boolean(fieldErrors.officialApplicationUrl)}
              onChange={(e) => {
                clearFieldError("officialApplicationUrl");
                setOfficialApplicationUrl(e.target.value);
              }}
              placeholder="https://careers.company.in/..."
            />
            {fieldErrors.officialApplicationUrl?.[0] ? (
              <p className="text-[11px] text-danger">
                {fieldErrors.officialApplicationUrl[0]}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="intake-req-id">Requisition / External ID</Label>
            <Input
              id="intake-req-id"
              value={externalJobId}
              aria-invalid={Boolean(fieldErrors.externalJobId)}
              onChange={(e) => {
                clearFieldError("externalJobId");
                setExternalJobId(e.target.value);
              }}
              placeholder="Optional Req ID for deduplication"
            />
            {fieldErrors.externalJobId?.[0] ? (
              <p className="text-[11px] text-danger">
                {fieldErrors.externalJobId[0]}
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="intake-emp">Employment type</Label>
              <AppSelect
                id="intake-emp"
                value={employmentType}
                onValueChange={(val) =>
                  setEmploymentType(val as EmploymentType | "")
                }
                options={[
                  { value: "", label: "Unspecified" },
                  ...EMPLOYMENT_TYPES.map((t) => ({
                    value: t,
                    label: employmentTypeLabels[t],
                  })),
                ]}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="intake-mode">Work mode</Label>
              <AppSelect
                id="intake-mode"
                value={workMode}
                onValueChange={(val) => setWorkMode(val as WorkMode | "")}
                options={[
                  { value: "", label: "Unspecified" },
                  ...WORK_MODES.map((m) => ({
                    value: m,
                    label: workModeLabels[m],
                  })),
                ]}
              />
            </div>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="intake-loc-text">Location notes (free text)</Label>
            <Input
              id="intake-loc-text"
              value={locationText}
              aria-invalid={Boolean(fieldErrors.locationText)}
              onChange={(e) => {
                clearFieldError("locationText");
                setLocationText(e.target.value);
              }}
              placeholder="e.g. Bengaluru, Hybrid (Remote eligible within India)"
            />
            {fieldErrors.locationText?.[0] ? (
              <p className="text-[11px] text-danger">
                {fieldErrors.locationText[0]}
              </p>
            ) : null}
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[11px] text-foreground-subtle">
                Select canonical Indian locations.
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowNewLocation((prev) => !prev)}
              >
                {showNewLocation ? "Cancel" : "Create location"}
              </Button>
            </div>
            {showNewLocation ? (
              <div className="mt-2 grid grid-cols-1 gap-2 rounded-md border border-border bg-surface-muted/60 p-3 sm:grid-cols-4">
                <Input
                  placeholder="City *"
                  value={newLocCity}
                  onChange={(e) => setNewLocCity(e.target.value)}
                />
                <Input
                  placeholder="State *"
                  value={newLocState}
                  onChange={(e) => setNewLocState(e.target.value)}
                />
                <Input
                  placeholder="Region *"
                  value={newLocRegion}
                  onChange={(e) => setNewLocRegion(e.target.value)}
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={busy !== null}
                  onClick={handleQuickCreateLocation}
                >
                  Save
                </Button>
              </div>
            ) : null}
            {locations.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {locations.map((loc) => (
                  <label
                    key={loc.id}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-surface-muted/50 px-2 py-1 text-xs"
                  >
                    <Checkbox
                      checked={locationIds.includes(loc.id)}
                      onCheckedChange={() => toggleLocation(loc.id)}
                    />
                    <span>{loc.city}</span>
                  </label>
                ))}
              </div>
            ) : null}
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="intake-raw-jd">
                Complete job description (private admin paste — never scraped)
              </Label>
              {rawDescription.length > 20000 || fieldErrors.rawDescription ? (
                <span
                  className={`text-[11px] tabular-nums ${
                    rawDescription.length > 60000 ? "text-danger" : "text-foreground-subtle"
                  }`}
                >
                  {rawDescription.length.toLocaleString()} / 60,000
                </span>
              ) : null}
            </div>
            <textarea
              id="intake-raw-jd"
              rows={9}
              value={rawDescription}
              aria-invalid={Boolean(fieldErrors.rawDescription)}
              onChange={(e) => {
                clearFieldError("rawDescription");
                setRawDescription(e.target.value);
              }}
              placeholder="Paste the complete job description text you manually reviewed here..."
              className="w-full rounded-md border border-border-strong bg-surface px-3 py-2 font-mono text-xs leading-relaxed text-foreground"
            />
            {fieldErrors.rawDescription?.[0] ? (
              <p className="text-[11px] text-danger">
                {fieldErrors.rawDescription[0]}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="intake-notes">Private administrator notes</Label>
            <Input
              id="intake-notes"
              value={adminNotes}
              aria-invalid={Boolean(fieldErrors.adminNotes)}
              onChange={(e) => {
                clearFieldError("adminNotes");
                setAdminNotes(e.target.value);
              }}
              placeholder="Source context, verification questions, follow-up notes..."
            />
            {fieldErrors.adminNotes?.[0] ? (
              <p className="text-[11px] text-danger">
                {fieldErrors.adminNotes[0]}
              </p>
            ) : null}
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <Button
            type="button"
            variant="outline"
            disabled={busy !== null}
            onClick={handleSaveIntake}
            className="w-full sm:w-auto"
          >
            {busy === "save" ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Save incomplete intake</span>
          </Button>

          <Button
            type="button"
            disabled={busy !== null}
            onClick={handleRunExtraction}
            className="h-auto min-h-10 w-full whitespace-normal py-2 text-center sm:w-auto sm:whitespace-nowrap"
          >
            {busy === "extract" ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>Extract &amp; check duplicates</span>
          </Button>
        </div>
      </section>

      {intakeWarnings.length > 0 ? (
        <section
          role="alert"
          className="rounded-lg border border-warning-border bg-warning-soft/60 p-4 text-xs"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold text-foreground">
                Possible duplicate intake record{intakeWarnings.length === 1 ? "" : "s"} in queue
              </p>
              <p className="text-foreground-muted">
                Review existing saved intake records before converting this entry to avoid creating two separate listings for the same requisition.
              </p>
              <ul className="list-disc space-y-0.5 pl-4 text-foreground-muted">
                {intakeWarnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      ) : null}

      {/* Duplicate Warning & Auditable Decisions */}
      {duplicates.length > 0 ? (
        <section
          role="region"
          aria-label="Potential duplicate matches"
          className="rounded-lg border border-warning-border bg-warning-soft/50 p-5"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-warning"
              aria-hidden="true"
            />
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                {duplicates.length} potential duplicate match
                {duplicates.length === 1 ? "" : "es"} detected
              </h2>
              <p className="mt-0.5 text-xs text-foreground-muted">
                Listings are never merged silently. Review the match signals and
                record an auditable decision below.
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {duplicates.map((m) => (
              <div
                key={m.opportunityId}
                className="rounded-md border border-border bg-surface p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/admin/jobs/${m.opportunityId}/edit`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm font-semibold text-foreground hover:text-accent hover:underline"
                    >
                      <span>{m.title}</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </Link>
                    <Badge variant="outline">{m.companyName}</Badge>
                    <Badge variant="neutral">{statusLabels[m.status]}</Badge>
                    <Badge
                      variant={m.confidence === "high" ? "danger" : "warning"}
                    >
                      {m.confidence} confidence
                      {m.score != null ? ` (${m.score}%)` : ""}
                    </Badge>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="accent"
                    disabled={busy !== null}
                    onClick={() =>
                      handleDuplicateDecision("attach_source", m.opportunityId)
                    }
                  >
                    <CopyCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Attach source to this opportunity</span>
                  </Button>
                </div>

                <ul className="mt-2 list-inside list-disc text-xs text-foreground-muted">
                  {m.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
            <Input
              value={decisionReason}
              onChange={(e) => setDecisionReason(e.target.value)}
              placeholder="Audit reason (optional, e.g. different city or batch)"
              className="max-w-md bg-surface text-xs"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy !== null}
                onClick={() => handleDuplicateDecision("keep_separate")}
              >
                Keep separate
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy !== null}
                onClick={() => handleDuplicateDecision("mark_unrelated")}
              >
                Mark unrelated
              </Button>
            </div>
          </div>
        </section>
      ) : null}

      {/* Extraction Preview & Approval */}
      {extractedSnapshot ? (
        <section className="space-y-4 rounded-lg border border-border bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Extracted details — double-check before posting
              </h2>
              <p className="mt-0.5 text-xs text-foreground-muted">
                Undisclosed fields remain blank/null. Confirm every detail is
                accurate before publishing directly to the live website.
              </p>
            </div>
            {extractionResult?.warnings.length ? (
              <Badge variant="warning">Fallback / notice</Badge>
            ) : null}
          </div>

          {extractionResult?.warnings.map((w, idx) => (
            <p
              key={idx}
              className="rounded-md border border-warning-border bg-warning-soft px-3 py-2 text-xs text-warning"
            >
              {w}
            </p>
          ))}

          {confirmFields.length > 0 ? (
            <div className="rounded-md border border-border bg-surface-muted/60 p-3 text-xs">
              <p className="font-semibold text-foreground">
                Fields needing manual confirmation:
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {confirmFields.map((f) => (
                  <Badge key={f} variant="warning">
                    {f}
                  </Badge>
                ))}
              </div>
            </div>
          ) : null}

          {evidenceEntries.length > 0 ? (
            <div className="overflow-hidden rounded-md border border-border">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-muted/60 text-[11px] uppercase tracking-wider text-foreground-subtle">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Field</th>
                    <th className="px-3 py-2 font-semibold">Extracted Value</th>
                    <th className="px-3 py-2 font-semibold">Origin</th>
                    <th className="hidden px-3 py-2 font-semibold sm:table-cell">
                      Evidence Excerpt
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {evidenceEntries.map(([field, ev]) => (
                    <tr key={field}>
                      <td className="px-3 py-2 font-mono text-[11px] text-foreground">
                        {field}
                      </td>
                      <td className="px-3 py-2 text-foreground">{ev.value}</td>
                      <td className="px-3 py-2">
                        <Badge
                          variant={
                            ev.origin === "explicit" ? "accent" : "warning"
                          }
                        >
                          {ev.origin}
                        </Badge>
                      </td>
                      <td className="hidden px-3 py-2 text-foreground-muted sm:table-cell">
                        {ev.excerpt}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          <div className="space-y-3 border-t border-border pt-4">
            <div className="space-y-1.5">
              <Label htmlFor="convert-summary">
                Approved concise summary (required to convert)
              </Label>
              <Input
                id="convert-summary"
                value={convertSummary}
                onChange={(e) => setConvertSummary(e.target.value)}
                placeholder="Write or confirm the public summary (never auto-copied verbatim from restricted sources)."
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="accent"
                disabled={busy !== null || sourcePolicy.level === "block" || editingStatus === "converted"}
                onClick={() => handleConvert("published")}
              >
                {editingStatus === "converted" ? "Already posted" : "Publish live"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy !== null || editingStatus === "converted"}
                onClick={() => handleConvert("draft")}
              >
                Save as draft
              </Button>
            </div>
          </div>
        </section>
      ) : null}

      {/* Saved Intake Queue */}
      <section className="overflow-hidden rounded-lg border border-border bg-surface">
        <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold text-foreground">
            Saved intake records ({initialRecords.length})
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {INTAKE_FILTER_TABS.map((tab) => {
              const active = initialStatusFilter === tab.id;
              return (
                <Link
                  key={tab.id}
                  href={
                    tab.id === "all"
                      ? "/admin/intake"
                      : `/admin/intake?status=${tab.id}`
                  }
                  className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                    active
                      ? "border-accent-border bg-accent-soft text-accent"
                      : "border-border text-foreground-muted hover:bg-muted"
                  }`}
                >
                  {tab.label}
                </Link>
              );
            })}
          </div>
        </div>

        {initialRecords.length === 0 ? (
          <div className="p-10 text-center text-xs text-foreground-subtle">
            No intake records match this filter.
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {initialRecords.map((rec) => (
              <li
                key={rec.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => loadRecordIntoEditor(rec)}
                      className="text-left text-sm font-medium text-foreground hover:text-accent hover:underline"
                    >
                      {rec.title || "Untitled intake"}
                    </button>
                    <Badge
                      variant={
                        rec.intakeStatus === "duplicate_flagged"
                          ? "warning"
                          : rec.intakeStatus === "converted" ||
                              rec.intakeStatus === "attached_source"
                            ? "accent"
                            : "outline"
                      }
                    >
                      {intakeStatusLabels[rec.intakeStatus]}
                    </Badge>
                    {rec.duplicateMatches.length > 0 ? (
                      <Badge variant="danger">
                        {rec.duplicateMatches.length} dup
                      </Badge>
                    ) : null}
                    {rec.geoEligibility ? (
                      <Badge
                        variant={
                          rec.geoEligibility === "eligible_india"
                            ? "accent"
                            : "warning"
                        }
                      >
                        {geoEligibilityLabels[rec.geoEligibility]}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-xs text-foreground-muted">
                    {rec.companyName ?? rec.proposedCompanyName ?? "No company"}{" "}
                    · {rec.sourceName ?? "No source"} · Updated{" "}
                    {formatDateTimeIST(rec.updatedAt)}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {rec.linkedOpportunityId ? (
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/admin/jobs/${rec.linkedOpportunityId}/edit`}>
                        Open job
                      </Link>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => loadRecordIntoEditor(rec)}
                    >
                      Open
                    </Button>
                  )}
                  {rec.intakeStatus !== "archived" ? (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={busy !== null}
                      aria-label="Archive intake record"
                      title="Archive intake record"
                      onClick={() => handleArchive(rec.id)}
                    >
                      <Archive className="h-4 w-4 text-foreground-subtle" aria-hidden="true" />
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={busy !== null}
                    aria-label="Delete intake record"
                    title="Delete intake record permanently"
                    onClick={() =>
                      setDeleteTarget({
                        id: rec.id,
                        title: rec.title || "Untitled intake",
                      })
                    }
                    className="text-foreground-subtle hover:text-danger"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Recent Duplicate Resolution Audit Trail */}
      {auditEvents.length > 0 ? (
        <section className="rounded-lg border border-border bg-surface p-5">
          <h2 className="text-sm font-semibold text-foreground">
            Duplicate decision audit log ({auditEvents.length})
          </h2>
          <ul className="mt-3 divide-y divide-border rounded-md border border-border">
            {auditEvents.slice(0, 10).map((ev) => (
              <li
                key={ev.id}
                className="flex flex-col gap-1 p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <span className="font-medium text-foreground">
                    {duplicateDecisionLabels[ev.decision]}
                  </span>
                  {ev.reason ? (
                    <span className="text-foreground-muted"> — {ev.reason}</span>
                  ) : null}
                </div>
                <span className="tabular-nums text-foreground-subtle">
                  {formatDateTimeIST(ev.decidedAt)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete intake record permanently?</DialogTitle>
            <DialogDescription>
              This permanently removes “{deleteTarget?.title}” and its
              extraction history. Any already-created opportunity listing in the
              CMS will remain untouched. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={busy !== null}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleConfirmDelete()}
              className="bg-danger text-white hover:bg-danger/90"
            >
              {busy?.startsWith("del-") ? "Deleting…" : "Delete permanently"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
