"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  SearchCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import type {
  CompensationKind,
  CompensationPeriod,
  DuplicateMatchCandidate,
  EmploymentType,
  ExperienceBand,
  OpportunityStatus,
  WorkMode,
} from "@/types/domain";
import type {
  AdminOpportunityDetailRecord,
  AdminReferenceBundle,
} from "@/lib/repositories/admin-repository";
import {
  EMPLOYMENT_TYPES,
  EXPERIENCE_BANDS,
  GRADUATION_BATCH_OPTIONS,
  WORK_MODES,
} from "@/lib/filters";
import {
  employmentTypeLabels,
  experienceBandLabels,
  formatDateTimeIST,
  statusLabels,
  workModeLabels,
} from "@/lib/formatters";
import { slugify } from "@/lib/utils";
import {
  splitCommaValues,
  splitLines,
} from "@/lib/validation/admin-schemas";
import {
  checkPotentialDuplicatesAction,
  createQuickSkillAction,
  deleteOpportunityAction,
  upsertOpportunityAction,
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

interface OpportunityFormProps {
  initial?: AdminOpportunityDetailRecord | null;
  reference: AdminReferenceBundle;
  canDelete?: boolean;
}

const COMP_KINDS: Array<{ value: CompensationKind; label: string }> = [
  { value: "undisclosed", label: "Not disclosed (leave amounts blank)" },
  { value: "salary_range", label: "Salary / CTC range" },
  { value: "stipend_range", label: "Internship / Apprentice stipend" },
  { value: "pay_scale", label: "Government / PSU pay scale" },
  { value: "unpaid", label: "Unpaid" },
];

const COMP_PERIODS: Array<{ value: CompensationPeriod; label: string }> = [
  { value: "annual", label: "Annual (INR / year)" },
  { value: "monthly", label: "Monthly (INR / month)" },
  { value: "hourly", label: "Hourly (INR / hour)" },
];

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

export function OpportunityForm({
  initial,
  reference,
  canDelete = false,
}: OpportunityFormProps) {
  const router = useRouter();

  const [companyId, setCompanyId] = React.useState(
    initial?.companyId ?? reference.companies[0]?.id ?? ""
  );
  const [categoryId, setCategoryId] = React.useState(initial?.categoryId ?? "");
  const [title, setTitle] = React.useState(initial?.title ?? "");
  const [slug, setSlug] = React.useState(initial?.slug ?? "");
  const [slugTouched, setSlugTouched] = React.useState(Boolean(initial));
  const [summary, setSummary] = React.useState(initial?.summary ?? "");
  const [descriptionText, setDescriptionText] = React.useState(
    (initial?.descriptionParagraphs ?? []).join("\n\n")
  );
  const [responsibilitiesText, setResponsibilitiesText] = React.useState(
    (initial?.responsibilities ?? []).join("\n")
  );
  const [availableSkills, setAvailableSkills] = React.useState(reference.skills);
  const [newSkillName, setNewSkillName] = React.useState("");
  const [skillBusy, setSkillBusy] = React.useState(false);
  const [skillError, setSkillError] = React.useState<string | null>(null);
  const [requiredSkillIds, setRequiredSkillIds] = React.useState<string[]>(
    initial?.requiredSkillIds ?? []
  );
  const [preferredSkillIds, setPreferredSkillIds] = React.useState<string[]>(
    initial?.preferredSkillIds ?? []
  );

  async function handleAddSkill(target: "required" | "preferred") {
    const clean = newSkillName.trim();
    if (clean.length < 2) {
      setSkillError("Enter at least 2 characters for the skill name.");
      return;
    }
    setSkillBusy(true);
    setSkillError(null);
    const res = await createQuickSkillAction(clean);
    setSkillBusy(false);
    if (!res.ok || !res.data) {
      setSkillError(res.error ?? "Could not add skill.");
      return;
    }
    const added = res.data;
    setAvailableSkills((prev) =>
      prev.some((s) => s.id === added.id)
        ? prev
        : [...prev, added].sort((a, b) => a.name.localeCompare(b.name))
    );
    if (target === "required") {
      setRequiredSkillIds((prev) =>
        prev.includes(added.id) ? prev : [...prev, added.id]
      );
    } else {
      setPreferredSkillIds((prev) =>
        prev.includes(added.id) ? prev : [...prev, added.id]
      );
    }
    setNewSkillName("");
  }

  // Eligibility
  const [educationText, setEducationText] = React.useState(
    (initial?.education ?? []).join(", ")
  );
  const [branchesText, setBranchesText] = React.useState(
    (initial?.acceptedBranches ?? []).join(", ")
  );
  const [graduationBatches, setGraduationBatches] = React.useState<number[]>(
    initial?.graduationBatches ?? []
  );
  const [academicRequirements, setAcademicRequirements] = React.useState(
    initial?.academicRequirements ?? ""
  );
  const [backlogPolicy, setBacklogPolicy] = React.useState(
    initial?.backlogPolicy ?? ""
  );
  const [eligibilityNotesText, setEligibilityNotesText] = React.useState(
    (initial?.eligibilityNotes ?? []).join("\n")
  );

  // Experience & Role Format
  const [experienceBand, setExperienceBand] = React.useState<ExperienceBand>(
    (initial?.experienceBand as ExperienceBand) ?? "fresher"
  );
  const [minExp, setMinExp] = React.useState(
    initial?.minExperienceYears != null ? String(initial.minExperienceYears) : ""
  );
  const [maxExp, setMaxExp] = React.useState(
    initial?.maxExperienceYears != null ? String(initial.maxExperienceYears) : ""
  );
  const [employmentType, setEmploymentType] = React.useState<EmploymentType>(
    initial?.employmentType ?? "full_time"
  );
  const [workMode, setWorkMode] = React.useState<WorkMode>(
    initial?.workMode ?? "on_site"
  );
  const [locationIds, setLocationIds] = React.useState<string[]>(
    initial?.locationIds ?? []
  );
  const [vacancyCount, setVacancyCount] = React.useState(
    initial?.vacancyCount != null ? String(initial.vacancyCount) : ""
  );

  // Compensation
  const [compensationKind, setCompensationKind] = React.useState<CompensationKind>(
    (initial?.compensationKind as CompensationKind) ?? "undisclosed"
  );
  const [compensationMin, setCompensationMin] = React.useState(
    initial?.compensationMin != null ? String(initial.compensationMin) : ""
  );
  const [compensationMax, setCompensationMax] = React.useState(
    initial?.compensationMax != null ? String(initial.compensationMax) : ""
  );
  const [fixedPayInr, setFixedPayInr] = React.useState(
    initial?.fixedPayInr != null ? String(initial.fixedPayInr) : ""
  );
  const [variablePayInr, setVariablePayInr] = React.useState(
    initial?.variablePayInr != null ? String(initial.variablePayInr) : ""
  );
  const [compensationPeriod, setCompensationPeriod] =
    React.useState<CompensationPeriod>(
      (initial?.compensationPeriod as CompensationPeriod) ?? "annual"
    );
  const [compensationNotes, setCompensationNotes] = React.useState(
    initial?.compensationNotes ?? ""
  );

  // Application & Record History
  const [officialApplicationUrl, setOfficialApplicationUrl] = React.useState(
    initial?.officialApplicationUrl ?? ""
  );
  const [applicationDeadline, setApplicationDeadline] = React.useState(
    toDateInputValue(initial?.applicationDeadline)
  );
  const [originalPostedAt, setOriginalPostedAt] = React.useState(
    toDateInputValue(initial?.originalPostedAt)
  );
  const [instructionsText, setInstructionsText] = React.useState(
    (initial?.applicationInstructions ?? []).join("\n")
  );
  const [status, setStatus] = React.useState<OpportunityStatus>(
    initial?.status ?? "draft"
  );
  const [statusChangeReason, setStatusChangeReason] = React.useState("");
  const [needsReverification, setNeedsReverification] = React.useState(
    Boolean(initial?.needsReverification)
  );
  const [verificationNotes, setVerificationNotes] = React.useState(
    initial?.verificationNotes ?? ""
  );

  // Initial source reference (only on create)
  const [initialSourceId, setInitialSourceId] = React.useState(
    reference.sources[0]?.id ?? ""
  );
  const [initialSourceUrl, setInitialSourceUrl] = React.useState("");
  const [initialExternalJobId, setInitialExternalJobId] = React.useState("");

  // Duplicate detection state
  const [dupChecking, setDupChecking] = React.useState(false);
  const [duplicates, setDuplicates] = React.useState<DuplicateMatchCandidate[] | null>(
    null
  );

  const [submitting, setSubmitting] = React.useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [deleteReason, setDeleteReason] = React.useState("");
  const [deleting, setDeleting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  function toggleValue<T>(list: T[], val: T, setter: (next: T[]) => void) {
    setter(list.includes(val) ? list.filter((i) => i !== val) : [...list, val]);
  }

  async function runDuplicateCheck() {
    setDupChecking(true);
    setError(null);
    const res = await checkPotentialDuplicatesAction({
      excludeOpportunityId: initial?.id ?? null,
      companyId,
      title,
      locationIds,
      externalJobId: initialExternalJobId || null,
      sourceUrl: initialSourceUrl || null,
      applicationUrl: officialApplicationUrl || null,
    });
    setDupChecking(false);
    if (!res.ok) {
      setError(res.error ?? "Duplicate check failed.");
      return;
    }
    setDuplicates(res.data ?? []);
  }

  async function saveWithStatus(targetStatus: OpportunityStatus) {
    setSubmitting(true);
    setError(null);
    setSuccess(null);

    const payload = {
      id: initial?.id ?? null,
      companyId,
      categoryId: categoryId || null,
      title,
      slug,
      summary,
      descriptionParagraphs: descriptionText
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean),
      responsibilities: splitLines(responsibilitiesText),
      requiredSkillIds,
      preferredSkillIds,
      education: splitCommaValues(educationText),
      acceptedBranches: splitCommaValues(branchesText),
      graduationBatches,
      academicRequirements,
      backlogPolicy,
      eligibilityNotes: splitLines(eligibilityNotesText),
      experienceBand,
      minExperienceYears: minExp,
      maxExperienceYears: maxExp,
      compensationKind,
      compensationMin:
        compensationKind === "undisclosed" || compensationKind === "unpaid"
          ? null
          : compensationMin,
      compensationMax:
        compensationKind === "undisclosed" || compensationKind === "unpaid"
          ? null
          : compensationMax,
      fixedPayInr:
        compensationKind === "undisclosed" || compensationKind === "unpaid"
          ? null
          : fixedPayInr,
      variablePayInr:
        compensationKind === "undisclosed" || compensationKind === "unpaid"
          ? null
          : variablePayInr,
      compensationPeriod:
        compensationKind === "salary_range" ||
        compensationKind === "stipend_range" ||
        compensationKind === "pay_scale"
          ? compensationPeriod
          : null,
      compensationNotes,
      locationIds,
      workMode,
      employmentType,
      status: targetStatus,
      applicationDeadline: applicationDeadline
        ? `${applicationDeadline}T18:29:00.000Z`
        : null,
      originalPostedAt: originalPostedAt
        ? `${originalPostedAt}T06:30:00.000Z`
        : null,
      applicationInstructions: splitLines(instructionsText),
      officialApplicationUrl,
      vacancyCount,
      needsReverification,
      verificationNotes,
      initialSourceId: !initial && initialSourceUrl ? initialSourceId : null,
      initialSourceUrl: !initial ? initialSourceUrl : null,
      initialExternalJobId: !initial ? initialExternalJobId : null,
      statusChangeReason,
    };

    const res = await upsertOpportunityAction(payload);
    setSubmitting(false);

    if (!res.ok) {
      const firstFieldError = res.fieldErrors
        ? Object.entries(res.fieldErrors).find(
            ([, msgs]) => Array.isArray(msgs) && msgs.length > 0
          )
        : undefined;
      setError(
        firstFieldError
          ? `${res.error ?? "Validation failed."} (${firstFieldError[0]}: ${firstFieldError[1][0]})`
          : (res.error ?? "Unable to save opportunity.")
      );
      return;
    }

    setStatus(targetStatus);
    setStatusChangeReason("");
    setSuccess(
      initial
        ? `Saved (${statusLabels[targetStatus]}). Public views revalidated.`
        : "Opportunity created."
    );

    if (!initial && res.data?.id) {
      router.push(`/admin/jobs/${res.data.id}/edit`);
    } else {
      router.refresh();
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void saveWithStatus(status);
      }}
      className="space-y-6"
    >
      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-danger-border bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {success ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-md border border-accent-border bg-accent-soft px-4 py-3 text-sm text-accent"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{success}</span>
        </div>
      ) : null}

      {/* Duplicate Detection Banner */}
      {duplicates !== null ? (
        duplicates.length === 0 ? (
          <div className="flex items-center gap-2 rounded-md border border-accent-border bg-accent-soft px-4 py-3 text-xs text-accent">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              No potential duplicates matched by requisition ID, normalized URL,
              or company + title similarity.
            </span>
          </div>
        ) : (
          <div
            role="region"
            aria-label="Potential duplicate warnings"
            className="rounded-lg border border-warning-border bg-warning-soft p-4 text-warning"
          >
            <div className="flex items-center gap-2 text-sm font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {duplicates.length} potential duplicate
                {duplicates.length === 1 ? "" : "s"} found — review before
                creating or publishing
              </span>
            </div>
            <ul className="mt-3 space-y-2 text-xs">
              {duplicates.map((match) => (
                <li
                  key={match.opportunityId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-warning-border/60 bg-surface p-3 text-foreground"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold">{match.title}</span>
                      <Badge
                        variant={
                          match.confidence === "high" ? "danger" : "warning"
                        }
                      >
                        {match.confidence} match
                      </Badge>
                      <Badge variant="outline">
                        {statusLabels[match.status]}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-foreground-muted">
                      {match.companyName} · {match.reasons.join(" · ")}
                    </p>
                  </div>
                  <Link
                    href={`/admin/jobs/${match.opportunityId}/edit`}
                    className="font-medium text-accent hover:underline"
                  >
                    Open & attach source →
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )
      ) : null}

      {/* 1. Company & Core Role */}
      <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">
            1. Company & Core Role
          </h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={dupChecking || !title.trim()}
            onClick={runDuplicateCheck}
          >
            {dupChecking ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <SearchCheck className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Check duplicates</span>
          </Button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="job-company">Company *</Label>
            <AppSelect
              id="job-company"
              required
              value={companyId}
              onValueChange={setCompanyId}
              options={[
                { value: "", label: "Select company..." },
                ...reference.companies.map((c) => ({
                  value: c.id,
                  label: c.name,
                })),
              ]}
            />
            {reference.companies.length === 0 ? (
              <p className="text-[11px] text-warning">
                Create a company first under{" "}
                <Link href="/admin/companies/new" className="underline">
                  Companies → New
                </Link>
                .
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="job-category">Job category</Label>
            <AppSelect
              id="job-category"
              value={categoryId}
              onValueChange={setCategoryId}
              options={[
                { value: "", label: "Unassigned" },
                ...reference.categories.map((c) => ({
                  value: c.id,
                  label: c.name,
                })),
              ]}
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="job-title">Job title *</Label>
            <Input
              id="job-title"
              required
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (!slugTouched) setSlug(slugify(e.target.value));
              }}
              placeholder="e.g. Graduate Engineer Trainee — Power Systems"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="job-slug">Canonical URL slug *</Label>
            <Input
              id="job-slug"
              required
              readOnly={Boolean(initial && initial.status !== "draft")}
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value);
              }}
              className="font-mono text-xs read-only:bg-surface-muted read-only:text-foreground-muted"
            />
            <p className="text-[11px] text-foreground-subtle">
              {initial && initial.status !== "draft"
                ? `Permanent link locked at /opportunities/${slug}`
                : "An immutable ID suffix is appended automatically on save so shared links never break."}
            </p>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="job-summary">Concise summary * (shown on cards & SEO)</Label>
            <textarea
              id="job-summary"
              required
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="1–2 factual sentences describing the role."
              className="w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-foreground-subtle focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="job-desc">
              Full description (blank line separates paragraphs)
            </Label>
            <textarea
              id="job-desc"
              rows={4}
              value={descriptionText}
              onChange={(e) => setDescriptionText(e.target.value)}
              className="w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-foreground-subtle focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="job-resp">Responsibilities (one per line)</Label>
            <textarea
              id="job-resp"
              rows={3}
              value={responsibilitiesText}
              onChange={(e) => setResponsibilitiesText(e.target.value)}
              className="w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-foreground-subtle focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="job-type">Employment type *</Label>
            <AppSelect
              id="job-type"
              value={employmentType}
              onValueChange={(val) =>
                setEmploymentType(val as EmploymentType)
              }
              options={EMPLOYMENT_TYPES.map((t) => ({
                value: t,
                label: employmentTypeLabels[t],
              }))}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="job-vacancies">Vacancy count (leave blank if undisclosed)</Label>
            <Input
              id="job-vacancies"
              type="number"
              min={1}
              value={vacancyCount}
              onChange={(e) => setVacancyCount(e.target.value)}
              placeholder="Undisclosed"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="job-exp-band">Experience band *</Label>
            <AppSelect
              id="job-exp-band"
              value={experienceBand}
              onValueChange={(val) =>
                setExperienceBand(val as ExperienceBand)
              }
              options={EXPERIENCE_BANDS.map((b) => ({
                value: b,
                label: experienceBandLabels[b],
              }))}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="job-min-exp">Min yrs</Label>
              <Input
                id="job-min-exp"
                type="number"
                step="0.5"
                min={0}
                value={minExp}
                onChange={(e) => setMinExp(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="job-max-exp">Max yrs</Label>
              <Input
                id="job-max-exp"
                type="number"
                step="0.5"
                min={0}
                value={maxExp}
                onChange={(e) => setMaxExp(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="mt-5 space-y-4 border-t border-border pt-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1">
              <Label htmlFor="job-new-skill">Add skill</Label>
              <Input
                id="job-new-skill"
                value={newSkillName}
                onChange={(e) => {
                  setSkillError(null);
                  setNewSkillName(e.target.value);
                }}
                placeholder="e.g. Python, Data Structures, Operating Systems"
                maxLength={80}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleAddSkill("required");
                  }
                }}
              />
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={skillBusy}
                onClick={() => void handleAddSkill("required")}
              >
                {skillBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
                <span>+ Required</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={skillBusy}
                onClick={() => void handleAddSkill("preferred")}
              >
                <span>+ Preferred</span>
              </Button>
            </div>
          </div>
          {skillError ? (
            <p className="text-[11px] text-danger">{skillError}</p>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-medium text-foreground-subtle">
                Required skills ({requiredSkillIds.length})
              </p>
              {availableSkills.length === 0 ? (
                <p className="text-xs italic text-foreground-subtle">
                  No skills added yet. Use the box above to add one.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {availableSkills.map((sk) => {
                    const active = requiredSkillIds.includes(sk.id);
                    return (
                      <button
                        key={sk.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          toggleValue(requiredSkillIds, sk.id, setRequiredSkillIds)
                        }
                        className={`rounded-sm border px-2 py-0.5 text-xs transition-colors cursor-pointer ${
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border-strong bg-surface text-foreground-muted hover:bg-surface-muted"
                        }`}
                      >
                        {sk.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <div>
              <p className="mb-2 text-xs font-medium text-foreground-subtle">
                Preferred skills ({preferredSkillIds.length})
              </p>
              {availableSkills.length === 0 ? (
                <p className="text-xs italic text-foreground-subtle">
                  No skills added yet. Use the box above to add one.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {availableSkills.map((sk) => {
                    const active = preferredSkillIds.includes(sk.id);
                    return (
                      <button
                        key={sk.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          toggleValue(preferredSkillIds, sk.id, setPreferredSkillIds)
                        }
                        className={`rounded-sm border px-2 py-0.5 text-xs transition-colors cursor-pointer ${
                          active
                            ? "border-accent-border bg-accent-soft text-accent"
                            : "border-border-strong bg-surface text-foreground-muted hover:bg-surface-muted"
                        }`}
                      >
                        {sk.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Eligibility */}
      <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
        <h2 className="text-sm font-semibold text-foreground">
          2. Eligibility & Qualifications
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="job-edu">Qualifications (comma-separated)</Label>
            <Input
              id="job-edu"
              value={educationText}
              onChange={(e) => setEducationText(e.target.value)}
              placeholder="B.E. / B.Tech, Diploma, Any Graduate"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="job-branches">Accepted branches (comma-separated)</Label>
            <Input
              id="job-branches"
              value={branchesText}
              onChange={(e) => setBranchesText(e.target.value)}
              placeholder="CSE, ECE, Electrical, Mechanical"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="job-acad">Academic requirements</Label>
            <Input
              id="job-acad"
              value={academicRequirements}
              onChange={(e) => setAcademicRequirements(e.target.value)}
              placeholder="Leave blank if not specified"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="job-backlog">Backlog restrictions</Label>
            <Input
              id="job-backlog"
              value={backlogPolicy}
              onChange={(e) => setBacklogPolicy(e.target.value)}
              placeholder="e.g. No active backlogs"
            />
          </div>
          <div className="sm:col-span-2">
            <p className="mb-2 text-xs font-medium text-foreground-subtle">
              Graduation years
            </p>
            <div className="flex flex-wrap gap-2">
              {GRADUATION_BATCH_OPTIONS.map((batch) => {
                const active = graduationBatches.includes(batch);
                return (
                  <button
                    key={batch}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      toggleValue(graduationBatches, batch, setGraduationBatches)
                    }
                    className={`rounded-md border px-3 py-1 text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border-strong bg-surface text-foreground-muted hover:bg-surface-muted"
                    }`}
                  >
                    {batch}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="job-elig-notes">Other eligibility criteria (one per line)</Label>
            <textarea
              id="job-elig-notes"
              rows={2}
              value={eligibilityNotesText}
              onChange={(e) => setEligibilityNotesText(e.target.value)}
              className="w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-foreground focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25"
            />
          </div>
        </div>
      </section>

      {/* 3. Compensation */}
      <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
        <h2 className="text-sm font-semibold text-foreground">
          3. Compensation (INR — leave undisclosed values blank)
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
            <Label htmlFor="job-comp-kind">Compensation type</Label>
            <AppSelect
              id="job-comp-kind"
              value={compensationKind}
              onValueChange={(val) =>
                setCompensationKind(val as CompensationKind)
              }
              options={COMP_KINDS}
            />
          </div>

          {compensationKind !== "undisclosed" && compensationKind !== "unpaid" ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="job-comp-period">Period</Label>
                <AppSelect
                  id="job-comp-period"
                  value={compensationPeriod}
                  onValueChange={(val) =>
                    setCompensationPeriod(val as CompensationPeriod)
                  }
                  options={COMP_PERIODS}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="job-comp-min">Min (INR)</Label>
                <Input
                  id="job-comp-min"
                  type="number"
                  min={0}
                  value={compensationMin}
                  onChange={(e) => setCompensationMin(e.target.value)}
                  placeholder="e.g. 600000 or 25000"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="job-comp-max">Max (INR)</Label>
                <Input
                  id="job-comp-max"
                  type="number"
                  min={0}
                  value={compensationMax}
                  onChange={(e) => setCompensationMax(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="job-fixed-pay">Fixed pay INR (if known)</Label>
                <Input
                  id="job-fixed-pay"
                  type="number"
                  min={0}
                  value={fixedPayInr}
                  onChange={(e) => setFixedPayInr(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="job-var-pay">Variable pay INR (if known)</Label>
                <Input
                  id="job-var-pay"
                  type="number"
                  min={0}
                  value={variablePayInr}
                  onChange={(e) => setVariablePayInr(e.target.value)}
                />
              </div>
            </>
          ) : null}

          <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
            <Label htmlFor="job-comp-notes">Compensation notes</Label>
            <Input
              id="job-comp-notes"
              value={compensationNotes}
              onChange={(e) => setCompensationNotes(e.target.value)}
              placeholder="e.g. Pay Level 6 equivalent, includes relocation allowance"
            />
          </div>
        </div>
      </section>

      {/* 4. Location & Work Mode */}
      <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
        <h2 className="text-sm font-semibold text-foreground">
          4. Location & Work Mode
        </h2>
        <div className="mt-4 space-y-4">
          <div className="space-y-1.5 max-w-xs">
            <Label htmlFor="job-work-mode">Work mode *</Label>
            <AppSelect
              id="job-work-mode"
              value={workMode}
              onValueChange={(val) => setWorkMode(val as WorkMode)}
              options={WORK_MODES.map((m) => ({
                value: m,
                label: workModeLabels[m],
              }))}
            />
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-foreground-subtle">
              Cities / locations in India * (select at least one)
            </p>
            <div className="flex flex-wrap gap-2">
              {reference.locations.map((loc) => {
                const active = locationIds.includes(loc.id);
                return (
                  <button
                    key={loc.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleValue(locationIds, loc.id, setLocationIds)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "border-accent-border bg-accent-soft text-accent"
                        : "border-border-strong bg-surface text-foreground-muted hover:bg-surface-muted"
                    }`}
                  >
                    {loc.city}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 5. Application & Source Attribution */}
      <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
        <h2 className="text-sm font-semibold text-foreground">
          5. Application Destination & Dates
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="job-app-url">
              Official employer application URL
            </Label>
            <Input
              id="job-app-url"
              type="url"
              value={officialApplicationUrl}
              onChange={(e) => setOfficialApplicationUrl(e.target.value)}
              placeholder="https://careers.employer.example/apply/..."
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="job-source-posted">
              Original posted date on source (if known)
            </Label>
            <Input
              id="job-source-posted"
              type="date"
              value={originalPostedAt}
              onChange={(e) => setOriginalPostedAt(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="job-deadline">
              Application deadline (leave blank if not specified)
            </Label>
            <Input
              id="job-deadline"
              type="date"
              value={applicationDeadline}
              onChange={(e) => setApplicationDeadline(e.target.value)}
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="job-instructions">
              Application instructions (one step per line)
            </Label>
            <textarea
              id="job-instructions"
              rows={2}
              value={instructionsText}
              onChange={(e) => setInstructionsText(e.target.value)}
              className="w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-foreground focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25"
            />
          </div>

          {!initial && reference.sources.length > 0 ? (
            <>
              <div className="border-t border-border pt-4 space-y-1.5">
                <Label htmlFor="job-init-source">Initial source platform</Label>
                <AppSelect
                  id="job-init-source"
                  value={initialSourceId}
                  onValueChange={setInitialSourceId}
                  options={reference.sources.map((s) => ({
                    value: s.id,
                    label: s.name,
                  }))}
                />
              </div>
              <div className="border-t border-border pt-4 space-y-1.5">
                <Label htmlFor="job-init-req">Requisition ID (optional)</Label>
                <Input
                  id="job-init-req"
                  value={initialExternalJobId}
                  onChange={(e) => setInitialExternalJobId(e.target.value)}
                  placeholder="Helps prevent duplicate records"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="job-init-url">Original source URL (optional)</Label>
                <Input
                  id="job-init-url"
                  type="url"
                  value={initialSourceUrl}
                  onChange={(e) => setInitialSourceUrl(e.target.value)}
                  placeholder="https://... (separate from employer apply link if different)"
                />
              </div>
            </>
          ) : null}
        </div>
      </section>

      {/* 6. Record History & Verification */}
      <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
        <h2 className="text-sm font-semibold text-foreground">
          6. Status & Verification
        </h2>

        {initial ? (
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs tabular-nums text-foreground-muted">
            <span>
              First discovered:{" "}
              <strong className="text-foreground">
                {formatDateTimeIST(initial.firstDiscoveredAt)}
              </strong>
            </span>
            <span>
              Last verified by admin:{" "}
              <strong className="text-foreground">
                {formatDateTimeIST(initial.lastVerifiedAt)}
              </strong>
            </span>
          </div>
        ) : null}

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="job-status">Listing status</Label>
            <AppSelect
              id="job-status"
              value={status}
              onValueChange={(val) => setStatus(val as OpportunityStatus)}
              options={(
                [
                  "draft",
                  "published",
                  "closing_soon",
                  "closed",
                  "expired",
                  "archived",
                ] as OpportunityStatus[]
              ).map((s) => ({
                value: s,
                label: statusLabels[s],
              }))}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="job-reason">Audit note / status reason</Label>
            <Input
              id="job-reason"
              value={statusChangeReason}
              onChange={(e) => setStatusChangeReason(e.target.value)}
              placeholder="Optional note logged to status history"
            />
          </div>

          <div className="flex items-center gap-2.5 sm:col-span-2">
            <Checkbox
              id="job-reverify"
              checked={needsReverification}
              onCheckedChange={(v) => setNeedsReverification(v === true)}
            />
            <Label htmlFor="job-reverify" className="font-normal cursor-pointer">
              Flag for re-verification queue
            </Label>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="job-verify-notes">Internal verification notes (private)</Label>
            <Input
              id="job-verify-notes"
              value={verificationNotes}
              onChange={(e) => setVerificationNotes(e.target.value)}
              placeholder="Never displayed publicly"
            />
          </div>
        </div>
      </section>

      {/* Optional AI Extraction Placeholder (Planned — non-authoritative) */}
      <section className="rounded-lg border border-dashed border-border-strong bg-surface-muted/40 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-foreground-subtle" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-foreground">
              AI-assisted job description extraction
            </h2>
          </div>
          <Badge variant="accent">Available in Intake</Badge>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-foreground-muted">
          Use <strong className="text-foreground">/admin/intake</strong> for
          optional pasted-JD extraction. Suggestions are staged strictly for
          human administrator review—extracted fields never automatically
          publish or bypass verification.
        </p>
      </section>

      {/* Sticky Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push("/admin/jobs")}
          >
            Back to list
          </Button>
          {initial && canDelete && initial.status === "draft" ? (
            <Button
              type="button"
              variant="ghost"
              disabled={submitting || deleting}
              onClick={() => {
                setDeleteReason("");
                setDeleteDialogOpen(true);
              }}
              className="text-danger hover:bg-danger-soft hover:text-danger"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Delete draft</span>
            </Button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {initial ? (
            <Button asChild type="button" variant="ghost">
              <Link href={`/admin/jobs/${initial.id}/preview`}>
                Preview listing
              </Link>
            </Button>
          ) : null}

          <Button
            type="button"
            variant="outline"
            disabled={submitting}
            onClick={() => void saveWithStatus("draft")}
          >
            Save as draft
          </Button>

          <Button
            type="button"
            variant="accent"
            disabled={submitting}
            onClick={() => void saveWithStatus("published")}
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : null}
            <span>{initial?.status === "published" ? "Update live" : "Publish now"}</span>
          </Button>

          <Button type="submit" disabled={submitting}>
            Save ({statusLabels[status]})
          </Button>
        </div>
      </div>

      {initial && canDelete && initial.status === "draft" ? (
        <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Delete draft permanently?</DialogTitle>
              <DialogDescription>
                Only draft opportunities can be permanently deleted. An audit
                record of “{initial.title}” (company, reference IDs, actor, and
                timestamp) will be preserved.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="delete-opp-reason">Reason (optional)</Label>
              <Input
                id="delete-opp-reason"
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder="e.g. Duplicate draft created by mistake"
                maxLength={300}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteDialogOpen(false)}
                disabled={deleting}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={deleting}
                className="bg-danger text-white hover:bg-danger/90"
                onClick={async () => {
                  setDeleting(true);
                  setError(null);
                  const res = await deleteOpportunityAction(initial.id, deleteReason);
                  setDeleting(false);
                  if (!res.ok) {
                    setDeleteDialogOpen(false);
                    setError(res.error ?? "Failed to delete draft opportunity.");
                    return;
                  }
                  setDeleteDialogOpen(false);
                  router.push("/admin/jobs");
                  router.refresh();
                }}
              >
                {deleting ? "Deleting…" : "Delete draft"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </form>
  );
}
