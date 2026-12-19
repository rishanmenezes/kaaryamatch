"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Lock, RotateCcw, SlidersHorizontal, Trash2 } from "lucide-react";
import {
  BRANCH_FILTER_OPTIONS,
  EDUCATION_FILTER_OPTIONS,
  GRADUATION_BATCH_OPTIONS,
} from "@/lib/filters";
import { employmentTypeLabels, workModeLabels } from "@/lib/formatters";
import {
  ALLOWED_EMPLOYMENT_TYPES,
  ALLOWED_WORK_MODES,
  CANDIDATE_EXPERIENCE_LEVELS,
  candidateExperienceLabels,
  candidatePreferencesSchema,
  createEmptyCandidatePreferences,
  splitTagList,
  type CandidateExperienceLevel,
  type CandidatePreferences,
} from "@/lib/candidate/preferences";
import { useCandidateWorkspace } from "@/components/opportunities/candidate-workspace-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { EmploymentType, WorkMode } from "@/types/domain";

export function PreferencesDrawer() {
  const {
    candidatePreferences,
    isPreferencesOpen,
    setPreferencesOpen,
    savePreferences,
    resetPreferences,
    deletePreferences,
  } = useCandidateWorkspace();

  return (
    <Sheet open={isPreferencesOpen} onOpenChange={setPreferencesOpen}>
      <SheetContent side="right" className="w-full max-w-xl">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>My Fit Preferences</span>
          </SheetTitle>
          <SheetDescription>
            Account-free matching stored strictly inside this browser. Nothing is
            uploaded or linked to any user profile.
          </SheetDescription>
        </SheetHeader>

        {isPreferencesOpen ? (
          <PreferencesDrawerBody
            key={candidatePreferences.updatedAt ?? "empty"}
            initial={candidatePreferences}
            onClose={() => setPreferencesOpen(false)}
            onSave={savePreferences}
            onReset={resetPreferences}
            onDelete={deletePreferences}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function PreferencesDrawerBody({
  initial,
  onClose,
  onSave,
  onReset,
  onDelete,
}: {
  initial: CandidatePreferences;
  onClose: () => void;
  onSave: (prefs: CandidatePreferences) => void;
  onReset: () => void;
  onDelete: () => void;
}) {
  const router = useRouter();
  const [degree, setDegree] = React.useState(initial.degree);
  const [qualification, setQualification] = React.useState(initial.qualification);
  const [college, setCollege] = React.useState(initial.college);
  const [branch, setBranch] = React.useState(initial.branch);
  const [graduationYear, setGraduationYear] = React.useState(
    initial.graduationYear !== null ? String(initial.graduationYear) : ""
  );
  const [academicScore, setAcademicScore] = React.useState(
    initial.academicScore !== null ? String(initial.academicScore) : ""
  );
  const [academicScale, setAcademicScale] = React.useState<"percentage" | "cgpa">(
    initial.academicScale
  );
  const [backlogStatus, setBacklogStatus] =
    React.useState<CandidatePreferences["backlogStatus"]>(initial.backlogStatus);
  const [experienceLevel, setExperienceLevel] =
    React.useState<CandidateExperienceLevel | "">(initial.experienceLevel ?? "");

  const [technicalSkills, setTechnicalSkills] = React.useState(
    initial.technicalSkills.join(", ")
  );
  const [programmingLanguages, setProgrammingLanguages] = React.useState(
    initial.programmingLanguages.join(", ")
  );
  const [frameworks, setFrameworks] = React.useState(initial.frameworks.join(", "));
  const [tools, setTools] = React.useState(initial.tools.join(", "));
  const [domainKnowledge, setDomainKnowledge] = React.useState(
    initial.domainKnowledge.join(", ")
  );

  const [desiredRoles, setDesiredRoles] = React.useState(
    initial.desiredRoles.join(", ")
  );
  const [industries, setIndustries] = React.useState(initial.industries.join(", "));
  const [preferredCities, setPreferredCities] = React.useState(
    initial.preferredCities.join(", ")
  );
  const [preferredStates, setPreferredStates] = React.useState(
    initial.preferredStates.join(", ")
  );
  const [workModes, setWorkModes] = React.useState<WorkMode[]>(initial.workModes);
  const [employmentTypes, setEmploymentTypes] = React.useState<EmploymentType[]>(
    initial.employmentTypes
  );
  const [expectedCtcMinLpa, setExpectedCtcMinLpa] = React.useState(
    initial.expectedCtcMinLpa !== null ? String(initial.expectedCtcMinLpa) : ""
  );
  const [expectedCtcMaxLpa, setExpectedCtcMaxLpa] = React.useState(
    initial.expectedCtcMaxLpa !== null ? String(initial.expectedCtcMaxLpa) : ""
  );
  const [error, setError] = React.useState<string | null>(null);

  function toggleWorkMode(mode: WorkMode) {
    setWorkModes((prev) =>
      prev.includes(mode) ? prev.filter((m) => m !== mode) : [...prev, mode]
    );
  }

  function toggleEmpType(t: EmploymentType) {
    setEmploymentTypes((prev) =>
      prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]
    );
  }

  function buildValidated(): CandidatePreferences | null {
    const scoreNum = academicScore.trim() ? Number(academicScore.trim()) : null;
    const minCtc = expectedCtcMinLpa.trim() ? Number(expectedCtcMinLpa.trim()) : null;
    const maxCtc = expectedCtcMaxLpa.trim() ? Number(expectedCtcMaxLpa.trim()) : null;

    if (scoreNum !== null && academicScale === "cgpa" && (scoreNum < 0 || scoreNum > 10)) {
      setError("CGPA must be between 0 and 10.");
      return null;
    }
    if (minCtc !== null && maxCtc !== null && minCtc > maxCtc) {
      setError("Minimum expected CTC cannot exceed maximum expected CTC.");
      return null;
    }

    const parsed = candidatePreferencesSchema.safeParse({
      degree,
      qualification,
      college,
      branch,
      graduationYear: graduationYear ? Number(graduationYear) : null,
      academicScore: scoreNum,
      academicScale,
      backlogStatus,
      experienceLevel: experienceLevel || null,
      technicalSkills: splitTagList(technicalSkills),
      programmingLanguages: splitTagList(programmingLanguages),
      frameworks: splitTagList(frameworks),
      tools: splitTagList(tools),
      domainKnowledge: splitTagList(domainKnowledge),
      desiredRoles: splitTagList(desiredRoles),
      industries: splitTagList(industries),
      preferredCities: splitTagList(preferredCities),
      preferredStates: splitTagList(preferredStates),
      workModes,
      employmentTypes,
      expectedCtcMinLpa: minCtc,
      expectedCtcMaxLpa: maxCtc,
      updatedAt: new Date().toISOString(),
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please review your inputs.");
      return null;
    }
    return parsed.data;
  }

  function handleSave(applyToJobs = false) {
    setError(null);
    const valid = buildValidated();
    if (!valid) return;
    onSave(valid);
    onClose();
    if (applyToJobs) {
      // Navigate to clean /jobs URL — never leak preferences into query parameters
      router.push("/jobs");
    }
  }

  function handleResetLocal() {
    onReset();
    const empty = createEmptyCandidatePreferences();
    setDegree(empty.degree);
    setQualification(empty.qualification);
    setCollege(empty.college);
    setBranch(empty.branch);
    setGraduationYear("");
    setAcademicScore("");
    setAcademicScale("percentage");
    setBacklogStatus("prefer_not_to_say");
    setExperienceLevel("");
    setTechnicalSkills("");
    setProgrammingLanguages("");
    setFrameworks("");
    setTools("");
    setDomainKnowledge("");
    setDesiredRoles("");
    setIndustries("");
    setPreferredCities("");
    setPreferredStates("");
    setWorkModes([]);
    setEmploymentTypes([]);
    setExpectedCtcMinLpa("");
    setExpectedCtcMaxLpa("");
    setError(null);
  }

  return (
    <>
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          <div className="flex items-start gap-2 rounded-md border border-accent-border bg-accent-soft/60 px-3 py-2.5 text-[11.5px] text-foreground-muted">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
            <span>
              Stored only in local browser storage (<code className="font-mono">localStorage</code>).
              College, academic score, and backlog status are never put in URLs
              or sent to third parties.
            </span>
          </div>

          {error ? (
            <div
              role="alert"
              className="rounded-md border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger"
            >
              {error}
            </div>
          ) : null}

          {/* Education */}
          <fieldset className="space-y-3">
            <legend className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Education
            </legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="pref-degree">Degree</Label>
                <select
                  id="pref-degree"
                  value={degree}
                  onChange={(e) => setDegree(e.target.value)}
                  className="h-9 w-full rounded-md border border-border-strong bg-surface px-2.5 text-sm text-foreground"
                >
                  <option value="">Select degree…</option>
                  {EDUCATION_FILTER_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="pref-branch">Branch / Stream</Label>
                <select
                  id="pref-branch"
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  className="h-9 w-full rounded-md border border-border-strong bg-surface px-2.5 text-sm text-foreground"
                >
                  <option value="">Select branch…</option>
                  {BRANCH_FILTER_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="pref-qual">Additional qualification</Label>
                <Input
                  id="pref-qual"
                  value={qualification}
                  onChange={(e) => setQualification(e.target.value)}
                  placeholder="e.g. Honours, Diploma, MCA"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pref-grad">Graduation year</Label>
                <select
                  id="pref-grad"
                  value={graduationYear}
                  onChange={(e) => setGraduationYear(e.target.value)}
                  className="h-9 w-full rounded-md border border-border-strong bg-surface px-2.5 text-sm text-foreground"
                >
                  <option value="">Unspecified</option>
                  {GRADUATION_BATCH_OPTIONS.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                  <option value="2023">2023</option>
                  <option value="2022">2022</option>
                  <option value="2021">2021</option>
                </select>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="pref-college">College / university (optional)</Label>
                <Input
                  id="pref-college"
                  value={college}
                  onChange={(e) => setCollege(e.target.value)}
                  placeholder="Stored locally only — never shared"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="pref-score">Score (optional)</Label>
                  <Input
                    id="pref-score"
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={academicScore}
                    onChange={(e) => setAcademicScore(e.target.value)}
                    placeholder={academicScale === "cgpa" ? "7.8" : "75"}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pref-scale">Scale</Label>
                  <select
                    id="pref-scale"
                    value={academicScale}
                    onChange={(e) =>
                      setAcademicScale(e.target.value as "percentage" | "cgpa")
                    }
                    className="h-9 w-full rounded-md border border-border-strong bg-surface px-2.5 text-sm text-foreground"
                  >
                    <option value="percentage">% (0–100)</option>
                    <option value="cgpa">CGPA (0–10)</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="pref-backlog">Active backlogs (optional)</Label>
                <select
                  id="pref-backlog"
                  value={backlogStatus}
                  onChange={(e) =>
                    setBacklogStatus(
                      e.target.value as CandidatePreferences["backlogStatus"]
                    )
                  }
                  className="h-9 w-full rounded-md border border-border-strong bg-surface px-2.5 text-sm text-foreground"
                >
                  <option value="prefer_not_to_say">Prefer not to say</option>
                  <option value="none">No active backlogs</option>
                  <option value="active">Have active backlog(s)</option>
                </select>
              </div>
            </div>
          </fieldset>

          {/* Experience */}
          <fieldset className="space-y-2 border-t border-border pt-4">
            <legend className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Experience
            </legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {CANDIDATE_EXPERIENCE_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  aria-pressed={experienceLevel === lvl}
                  onClick={() =>
                    setExperienceLevel((prev) => (prev === lvl ? "" : lvl))
                  }
                  className={
                    experienceLevel === lvl
                      ? "cursor-pointer rounded-md border border-accent-border bg-accent-soft px-2.5 py-2 text-xs font-semibold text-accent"
                      : "cursor-pointer rounded-md border border-border bg-surface px-2.5 py-2 text-xs font-medium text-foreground-muted hover:bg-muted"
                  }
                >
                  {candidateExperienceLabels[lvl]}
                </button>
              ))}
            </div>
          </fieldset>

          {/* Skills */}
          <fieldset className="space-y-3 border-t border-border pt-4">
            <legend className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Skills (comma-separated)
            </legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="pref-tech">Technical skills</Label>
                <Input
                  id="pref-tech"
                  value={technicalSkills}
                  onChange={(e) => setTechnicalSkills(e.target.value)}
                  placeholder="Data Structures, SQL, REST API"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pref-langs">Programming languages</Label>
                <Input
                  id="pref-langs"
                  value={programmingLanguages}
                  onChange={(e) => setProgrammingLanguages(e.target.value)}
                  placeholder="Python, Java, TypeScript"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pref-fw">Frameworks</Label>
                <Input
                  id="pref-fw"
                  value={frameworks}
                  onChange={(e) => setFrameworks(e.target.value)}
                  placeholder="React, Next.js, Spring Boot"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pref-tools">Tools</Label>
                <Input
                  id="pref-tools"
                  value={tools}
                  onChange={(e) => setTools(e.target.value)}
                  placeholder="Git, Docker, Excel, AutoCAD"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="pref-domain">Domain knowledge</Label>
                <Input
                  id="pref-domain"
                  value={domainKnowledge}
                  onChange={(e) => setDomainKnowledge(e.target.value)}
                  placeholder="Fintech, Embedded Systems, Manufacturing QA"
                />
              </div>
            </div>
          </fieldset>

          {/* Job Preferences */}
          <fieldset className="space-y-3 border-t border-border pt-4">
            <legend className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Job Preferences
            </legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="pref-roles">Desired roles</Label>
                <Input
                  id="pref-roles"
                  value={desiredRoles}
                  onChange={(e) => setDesiredRoles(e.target.value)}
                  placeholder="Software Engineer, Analyst"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pref-ind">Industries</Label>
                <Input
                  id="pref-ind"
                  value={industries}
                  onChange={(e) => setIndustries(e.target.value)}
                  placeholder="Software, Banking, Core Engineering"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pref-cities">Preferred Indian cities</Label>
                <Input
                  id="pref-cities"
                  value={preferredCities}
                  onChange={(e) => setPreferredCities(e.target.value)}
                  placeholder="Bengaluru, Hyderabad, Pune"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pref-states">Preferred states</Label>
                <Input
                  id="pref-states"
                  value={preferredStates}
                  onChange={(e) => setPreferredStates(e.target.value)}
                  placeholder="Karnataka, Maharashtra"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pref-ctc-min">Expected min CTC (LPA)</Label>
                <Input
                  id="pref-ctc-min"
                  type="number"
                  min="0"
                  step="0.5"
                  value={expectedCtcMinLpa}
                  onChange={(e) => setExpectedCtcMinLpa(e.target.value)}
                  placeholder="6"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pref-ctc-max">Expected max CTC (LPA)</Label>
                <Input
                  id="pref-ctc-max"
                  type="number"
                  min="0"
                  step="0.5"
                  value={expectedCtcMaxLpa}
                  onChange={(e) => setExpectedCtcMaxLpa(e.target.value)}
                  placeholder="12"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-foreground-muted">Work mode</p>
              <div className="flex flex-wrap gap-1.5">
                {ALLOWED_WORK_MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={workModes.includes(m)}
                    onClick={() => toggleWorkMode(m)}
                    className={
                      workModes.includes(m)
                        ? "cursor-pointer rounded-md border border-accent-border bg-accent-soft px-2.5 py-1.5 text-xs font-semibold text-accent"
                        : "cursor-pointer rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-foreground-muted hover:bg-muted"
                    }
                  >
                    {workModeLabels[m]}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-foreground-muted">Employment types</p>
              <div className="flex flex-wrap gap-1.5">
                {ALLOWED_EMPLOYMENT_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={employmentTypes.includes(t)}
                    onClick={() => toggleEmpType(t)}
                    className={
                      employmentTypes.includes(t)
                        ? "cursor-pointer rounded-md border border-accent-border bg-accent-soft px-2.5 py-1.5 text-xs font-semibold text-accent"
                        : "cursor-pointer rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-foreground-muted hover:bg-muted"
                    }
                  >
                    {employmentTypeLabels[t]}
                  </button>
                ))}
              </div>
            </div>
          </fieldset>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border p-4">
          <div className="flex items-center gap-1.5">
            <Button type="button" variant="ghost" size="sm" onClick={handleResetLocal}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onDelete();
                onClose();
              }}
              className="text-danger hover:text-danger"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Delete local data</span>
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => handleSave(false)}>
              Save locally
            </Button>
            <Button type="button" size="sm" onClick={() => handleSave(true)}>
              Save & match /jobs
            </Button>
          </div>
        </div>
    </>
  );
}
