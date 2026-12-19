"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  Lock,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import {
  analyzeResumeText,
  extractSkillsFromText,
  type ResumeAnalysisResult,
} from "@/lib/candidate/resume-analyzer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

interface ResumeAnalyzerProps {
  aiConfigured: boolean;
}

export function ResumeAnalyzer({ aiConfigured }: ResumeAnalyzerProps) {
  const [resumeText, setResumeText] = React.useState("");
  const [jobDescriptionText, setJobDescriptionText] = React.useState("");
  const [uploadConsent, setUploadConsent] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [uploadMessage, setUploadMessage] = React.useState<string | null>(null);
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const [analysis, setAnalysis] = React.useState<ResumeAnalysisResult | null>(null);
  const [jdOnlySkills, setJdOnlySkills] = React.useState<string[] | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  function handleAnalyze() {
    setUploadError(null);
    if (resumeText.trim().length > 0) {
      setAnalysis(analyzeResumeText(resumeText, jobDescriptionText));
      setJdOnlySkills(null);
    } else if (jobDescriptionText.trim().length > 0) {
      setAnalysis(null);
      setJdOnlySkills(extractSkillsFromText(jobDescriptionText));
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadMessage(null);

    const lower = file.name.toLowerCase();
    // Plain text / markdown processed 100% locally in browser — zero network calls!
    if (lower.endsWith(".txt") || lower.endsWith(".md")) {
      try {
        const text = await file.text();
        setResumeText(text.slice(0, 30000));
        setUploadMessage("Loaded locally in your browser — never sent to any server.");
      } catch {
        setUploadError("Could not read text file.");
      }
      e.target.value = "";
      return;
    }

    if (!lower.endsWith(".docx") && !lower.endsWith(".pdf")) {
      setUploadError("Supported formats: .txt, .md, .docx, or .pdf.");
      e.target.value = "";
      return;
    }

    if (!uploadConsent) {
      setUploadError(
        "Check the ephemeral processing consent box before selecting a .docx or .pdf file, or paste your resume text directly below."
      );
      e.target.value = "";
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.set("consent", "true");
      formData.set("file", file);

      const res = await fetch("/api/tools/extract-resume", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as {
        text?: string;
        warning?: string | null;
        ephemeralNote?: string;
        error?: string;
      };

      if (!res.ok || !json.text) {
        setUploadError(json.error ?? "Unable to extract text from file.");
      } else {
        setResumeText(json.text);
        setUploadMessage(
          json.warning ??
            json.ephemeralNote ??
            "Extracted in memory and discarded immediately."
        );
      }
    } catch {
      setUploadError("Network error while extracting file text.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  function handleClear() {
    setResumeText("");
    setJobDescriptionText("");
    setAnalysis(null);
    setJdOnlySkills(null);
    setUploadMessage(null);
    setUploadError(null);
    setUploadConsent(false);
  }

  return (
    <section
      aria-labelledby="resume-analyzer-heading"
      className="rounded-xl border border-border bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <FileText className="h-4 w-4 text-accent" aria-hidden="true" />
            <h2
              id="resume-analyzer-heading"
              className="text-base font-semibold tracking-[-0.015em] text-foreground"
            >
              Resume Readiness, JD Analyzer & Skills Gap
            </h2>
            <Badge variant="accent">Heuristic only</Badge>
          </div>
          <p className="mt-1 text-xs text-foreground-muted">
            Paste your resume (processed 100% inside your browser) and optionally
            a target job description to inspect section completeness, unclear
            phrasing, formatting risks, and skill gaps.
          </p>
        </div>

        <Badge variant="outline" className="gap-1">
          <Sparkles className="h-3 w-3 text-foreground-subtle" aria-hidden="true" />
          <span>
            {aiConfigured
              ? "Heuristic mode (no auto AI upload)"
              : "AI unavailable (no API key)"}
          </span>
        </Badge>
      </div>

      {/* Privacy Notice */}
      <div className="mt-4 flex items-start gap-2 rounded-lg border border-accent-border bg-accent-soft/50 p-3 text-xs text-foreground-muted">
        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
        <p>
          <strong className="text-foreground">Privacy guarantee:</strong> Pasted
          text and <code className="font-mono">.txt/.md</code> files never leave
          your browser. Nothing is stored in any database or sent to external AI
          services. Optional <code className="font-mono">.docx/.pdf</code>{" "}
          extraction runs strictly in server memory only after your explicit
          consent and zeroes the buffer immediately afterward.
        </p>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Resume input */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label htmlFor="resume-text-input">Resume text</Label>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.docx,.pdf"
                className="sr-only"
                aria-label="Select resume file"
                onChange={handleFileSelect}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Select file</span>
              </Button>
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-2 text-[11px] text-foreground-muted">
            <input
              type="checkbox"
              checked={uploadConsent}
              onChange={(e) => setUploadConsent(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 rounded border-border-strong"
            />
            <span>
              I consent to ephemeral in-memory text extraction for{" "}
              <code className="font-mono">.docx/.pdf</code> files (zero storage,
              zero logging, zero AI sharing). Not needed for pasted text or{" "}
              <code className="font-mono">.txt/.md</code>.
            </span>
          </label>

          <textarea
            id="resume-text-input"
            rows={10}
            value={resumeText}
            onChange={(e) => setResumeText(e.target.value)}
            placeholder="Paste your plain-text resume here to keep everything strictly inside this browser..."
            className="w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-xs leading-relaxed text-foreground"
          />
        </div>

        {/* Job description input */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="resume-jd-input">
              Target job description (optional)
            </Label>
            <span className="text-[11px] text-foreground-subtle">
              Enables comparison & skills gap
            </span>
          </div>
          <div className="h-[34px] text-[11px] leading-snug text-foreground-subtle">
            Paste only the job description you want to compare against (or paste
            a JD alone to extract its recognizable skill keywords).
          </div>
          <textarea
            id="resume-jd-input"
            rows={10}
            value={jobDescriptionText}
            onChange={(e) => setJobDescriptionText(e.target.value)}
            placeholder="Optional: paste a job description to compare skill overlap and identify gaps..."
            className="w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-xs leading-relaxed text-foreground"
          />
        </div>
      </div>

      {uploadError ? (
        <div
          role="alert"
          className="mt-3 flex items-center gap-2 rounded-md border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{uploadError}</span>
        </div>
      ) : null}

      {uploadMessage ? (
        <div
          role="status"
          className="mt-3 flex items-center gap-2 rounded-md border border-accent-border bg-accent-soft px-3 py-2 text-xs text-accent"
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{uploadMessage}</span>
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={handleClear}>
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Clear private text</span>
        </Button>
        <Button
          type="button"
          onClick={handleAnalyze}
          disabled={!resumeText.trim() && !jobDescriptionText.trim()}
        >
          Analyze locally
        </Button>
      </div>

      {/* JD-only keyword breakdown */}
      {jdOnlySkills ? (
        <div className="mt-6 rounded-lg border border-border bg-surface-muted/40 p-4 text-xs">
          <h3 className="font-semibold text-foreground">
            Detected job-description keywords ({jdOnlySkills.length})
          </h3>
          {jdOnlySkills.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {jdOnlySkills.map((s) => (
                <Badge key={s} variant="neutral">
                  {s}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-foreground-subtle">
              No dictionary skill terms matched — add your resume text to run full checks.
            </p>
          )}
        </div>
      ) : null}

      {/* Full Resume Readiness Output */}
      {analysis ? (
        <div className="mt-6 space-y-5 border-t border-border pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-foreground-muted tabular-nums">
              <span>{analysis.wordCount} words</span>
              <span>{analysis.lineCount} non-empty lines</span>
              <span>{analysis.detectedSkills.length} skills found</span>
              {analysis.estimatedExperienceText ? (
                <span>{analysis.estimatedExperienceText}</span>
              ) : null}
            </div>
            <span className="text-[11px] text-foreground-subtle">
              Heuristic recommendations — not an employer ATS score
            </span>
          </div>

          {/* Checklist */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {analysis.readinessChecks.map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-border bg-surface-muted/35 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">{item.label}</span>
                  <Badge
                    variant={
                      item.status === "strong"
                        ? "accent"
                        : item.status === "missing"
                          ? "danger"
                          : "warning"
                    }
                  >
                    {item.status === "strong"
                      ? "Strong"
                      : item.status === "missing"
                        ? "Missing"
                        : "Review"}
                  </Badge>
                </div>
                <p className="mt-1.5 text-foreground-muted">{item.finding}</p>
                <p className="mt-1 text-[11px] text-foreground-subtle">
                  {item.recommendation}
                </p>
              </div>
            ))}
          </div>

          {/* Comparison / Skills Gap */}
          {analysis.comparison ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-border bg-surface-muted/35 p-4 text-xs">
                <h3 className="font-semibold text-foreground">
                  Matching JD skills ({analysis.comparison.matchingSkills.length})
                </h3>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {analysis.comparison.matchingSkills.length > 0 ? (
                    analysis.comparison.matchingSkills.map((s) => (
                      <Badge key={s} variant="accent">
                        {s}
                      </Badge>
                    ))
                  ) : (
                    <span className="italic text-foreground-subtle">
                      No overlaps found among detected keywords.
                    </span>
                  )}
                </div>
              </div>
              <div className="rounded-lg border border-border bg-surface-muted/35 p-4 text-xs">
                <h3 className="font-semibold text-foreground">
                  Missing JD skills / learning priority (
                  {analysis.comparison.missingSkills.length})
                </h3>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {analysis.comparison.missingSkills.length > 0 ? (
                    analysis.comparison.missingSkills.map((s) => (
                      <Badge key={s} variant="warning">
                        {s}
                      </Badge>
                    ))
                  ) : (
                    <span className="italic text-foreground-subtle">
                      All detected JD keywords appear in your resume.
                    </span>
                  )}
                </div>
              </div>
            </div>
          ) : null}

          {/* Formatting & Unclear Description Flags */}
          {analysis.formattingIssues.length > 0 ||
          analysis.unclearDescriptions.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {analysis.formattingIssues.length > 0 ? (
                <div className="rounded-lg border border-warning-border bg-warning-soft/50 p-4 text-xs">
                  <h3 className="font-semibold text-foreground">
                    Formatting observations
                  </h3>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-foreground-muted">
                    {analysis.formattingIssues.map((issue, idx) => (
                      <li key={idx}>{issue}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {analysis.unclearDescriptions.length > 0 ? (
                <div className="rounded-lg border border-border bg-surface-muted/35 p-4 text-xs">
                  <h3 className="font-semibold text-foreground">
                    Potentially vague descriptions (
                    {analysis.unclearDescriptions.length})
                  </h3>
                  <ul className="mt-2 space-y-2 text-foreground-muted">
                    {analysis.unclearDescriptions.map((flag, idx) => (
                      <li key={idx}>
                        <span className="font-mono text-[10px] text-foreground-subtle">
                          Line {flag.lineNumber}:{" "}
                        </span>
                        <span className="text-foreground">&ldquo;{flag.excerpt}&rdquo;</span>
                        <p className="mt-0.5 text-[11px]">{flag.issue}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}

          <p className="text-[11px] text-foreground-subtle">
            {analysis.aiStatusNote}
          </p>
        </div>
      ) : null}
    </section>
  );
}
