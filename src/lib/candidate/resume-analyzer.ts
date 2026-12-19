/**
 * Privacy-first, client-side deterministic resume & job-description analyzer.
 * Runs 100% inside the user's browser for pasted text and .txt/.md files.
 *
 * IMPORTANT: Never promises guaranteed ATS compatibility or invents an
 * employer's proprietary ATS scoring algorithm. All findings are clearly
 * labelled as heuristic recommendations.
 */

const SKILL_DICTIONARY = [
  "TypeScript",
  "JavaScript",
  "Python",
  "Java",
  "C++",
  "C#",
  "Go",
  "Rust",
  "Kotlin",
  "Swift",
  "SQL",
  "PostgreSQL",
  "MySQL",
  "MongoDB",
  "Redis",
  "React",
  "Next.js",
  "Node.js",
  "Express",
  "Angular",
  "Vue",
  "Django",
  "Flask",
  "Spring Boot",
  "HTML",
  "CSS",
  "Tailwind CSS",
  "REST API",
  "GraphQL",
  "Git",
  "Docker",
  "Kubernetes",
  "AWS",
  "Azure",
  "GCP",
  "Linux",
  "CI/CD",
  "Data Structures",
  "Algorithms",
  "System Design",
  "Machine Learning",
  "Data Analysis",
  "Pandas",
  "NumPy",
  "Power BI",
  "Tableau",
  "Excel",
  "TensorFlow",
  "PyTorch",
  "AutoCAD",
  "SolidWorks",
  "MATLAB",
  "PLC",
  "SCADA",
  "VLSI",
  "Embedded C",
  "PCB Design",
  "Quality Assurance",
  "Manual Testing",
  "Selenium",
  "Playwright",
  "Financial Modeling",
  "Tally",
  "SAP",
  "GST",
  "Agile",
  "Scrum",
  "Figma",
  "UI/UX",
  "Communication",
  "Project Management",
  "Supply Chain",
  "Six Sigma",
];

const ACTION_VERBS = [
  "built",
  "developed",
  "designed",
  "implemented",
  "launched",
  "led",
  "managed",
  "automated",
  "improved",
  "reduced",
  "increased",
  "optimized",
  "delivered",
  "created",
  "analyzed",
  "migrated",
  "architected",
  "deployed",
  "streamlined",
  "resolved",
  "tested",
  "coordinated",
];

const WEAK_PHRASES = [
  { regex: /\bresponsible for\b/i, hint: 'Replace "responsible for" with a concrete action verb describing what you delivered.' },
  { regex: /\bworked on\b/i, hint: '"Worked on" is vague — state your specific contribution, tool used, and outcome.' },
  { regex: /\bhelped with\b/i, hint: 'Clarify your exact role instead of "helped with".' },
  { regex: /\bhard[- ]working\b/i, hint: 'Show evidence through projects or measurable results rather than generic adjectives.' },
  { regex: /\bteam player\b/i, hint: 'Demonstrate collaboration with an example of a shared project or team delivery.' },
  { regex: /\bfamiliar with\b/i, hint: 'Clarify whether you used the skill in a project, internship, or production setting.' },
];

export interface ReadinessCheckItem {
  id: string;
  label: string;
  status: "strong" | "needs_work" | "missing";
  finding: string;
  recommendation: string;
}

export interface UnclearPhraseFlag {
  lineNumber: number;
  excerpt: string;
  issue: string;
}

export interface ResumeSkillsComparison {
  jobSkillsDetected: string[];
  matchingSkills: string[];
  missingSkills: string[];
  learningPriority: Array<{ skill: string; reason: string }>;
}

export interface ResumeAnalysisResult {
  wordCount: number;
  lineCount: number;
  detectedSkills: string[];
  detectedEmail: boolean;
  detectedPhone: boolean;
  detectedLinks: boolean;
  estimatedExperienceText: string | null;
  detectedGraduationYears: number[];
  readinessChecks: ReadinessCheckItem[];
  missingSections: string[];
  formattingIssues: string[];
  unclearDescriptions: UnclearPhraseFlag[];
  comparison: ResumeSkillsComparison | null;
  mode: "heuristic";
  aiStatusNote: string;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function extractSkillsFromText(text: string): string[] {
  const found: string[] = [];
  for (const skill of SKILL_DICTIONARY) {
    const escaped = escapeRegex(skill);
    // Use boundary check safe for symbols like C++, C#, .js, UI/UX
    const regex = new RegExp(`(?<![a-zA-Z0-9])${escaped}(?![a-zA-Z0-9])`, "i");
    if (regex.test(text)) {
      found.push(skill);
    }
  }
  return found;
}

export function analyzeResumeText(
  resumeText: string,
  jobDescriptionText = ""
): ResumeAnalysisResult {
  const cleaned = resumeText.replace(/\r\n/g, "\n").trim();
  const lines = cleaned
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const words = cleaned.split(/\s+/).filter(Boolean);
  const lower = cleaned.toLowerCase();

  const detectedEmail = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(cleaned);
  const detectedPhone = /(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}|\+?\d{10,12}/.test(cleaned);
  const detectedLinks = /(linkedin\.com|github\.com|https?:\/\/|portfolio)/i.test(cleaned);

  const hasSummary = /\b(summary|objective|profile|about me|career summary)\b/i.test(lower);
  const hasEducation = /\b(education|academic|b\.?tech|b\.?e\.?|b\.?sc|bca|mca|m\.?tech|b\.?com|bba|mba|diploma|university|college)\b/i.test(lower);
  const hasSkillsSection = /\b(skills|technical skills|core competencies|technologies|tools)\b/i.test(lower);
  const hasExperienceSection = /\b(experience|work history|employment|professional experience)\b/i.test(lower);
  const hasProjects = /\b(projects|academic projects|key projects)\b/i.test(lower);
  const hasInternships = /\b(internship|internships|intern\b|industrial training|apprenticeship)\b/i.test(lower);

  const detectedSkills = extractSkillsFromText(cleaned);

  const expMatch = cleaned.match(/\b(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)(?:\s+of)?\s+(?:experience|exp)\b/i);
  const estimatedExperienceText = expMatch
    ? `Mentions ~${expMatch[1]} year(s) of experience`
    : /\bfresher\b|\bentry[- ]level\b|\bgraduate\b/i.test(lower)
      ? "Appears fresher / entry-level"
      : null;

  const yearMatches = Array.from(
    new Set(
      (cleaned.match(/\b(201[89]|202[0-9]|203[0-5])\b/g) ?? []).map((y) => Number(y))
    )
  ).sort((a, b) => a - b);

  // Bullet & formatting signals
  const bulletLines = lines.filter((l) => /^[-•*–]\s+/.test(l));
  const metricHits = cleaned.match(/\b\d+(?:\.\d+)?%|\b₹\s?\d+|\b\d+\s*(?:users|clients|hrs|hours|ms|sec|x|projects|members|lakhs|cr)\b/gi) ?? [];
  const actionVerbHits = ACTION_VERBS.filter((verb) =>
    new RegExp(`\\b${verb}\\b`, "i").test(cleaned)
  );

  const formattingIssues: string[] = [];
  if (words.length < 150) {
    formattingIssues.push("Very short resume text (<150 words) — important details or project outcomes may be missing.");
  }
  if (words.length > 1200) {
    formattingIssues.push("Long resume text (>1200 words) — consider trimming older or repetitive bullets for faster scanning.");
  }
  if (bulletLines.length === 0 && lines.length > 6) {
    formattingIssues.push("No bullet points detected — use concise bullet points under experience/projects for readability.");
  }
  if (/[│┃┌┐└┘├┤┬┴┼═║]/.test(cleaned)) {
    formattingIssues.push("Box-drawing / table-like characters detected — complex multi-column tables can scramble text parsing.");
  }
  const longLines = lines.filter((l) => l.length > 260);
  if (longLines.length > 0) {
    formattingIssues.push(`${longLines.length} very long line(s) (>260 chars) detected — break paragraphs into shorter bullets.`);
  }

  const unclearDescriptions: UnclearPhraseFlag[] = [];
  lines.forEach((line, idx) => {
    for (const phrase of WEAK_PHRASES) {
      if (phrase.regex.test(line)) {
        unclearDescriptions.push({
          lineNumber: idx + 1,
          excerpt: line.slice(0, 140),
          issue: phrase.hint,
        });
        break;
      }
    }
  });

  // Optional JD comparison (pure skill overlap — never fabricates requirements!)
  const jdClean = jobDescriptionText.trim();
  let comparison: ResumeSkillsComparison | null = null;
  if (jdClean.length > 0) {
    const jobSkillsDetected = extractSkillsFromText(jdClean);
    const resumeSkillSet = new Set(detectedSkills.map((s) => s.toLowerCase()));
    const matchingSkills = jobSkillsDetected.filter((s) => resumeSkillSet.has(s.toLowerCase()));
    const missingSkills = jobSkillsDetected.filter((s) => !resumeSkillSet.has(s.toLowerCase()));
    comparison = {
      jobSkillsDetected,
      matchingSkills,
      missingSkills,
      learningPriority: missingSkills.map((skill) => ({
        skill,
        reason: "Explicitly appears in the supplied job description text.",
      })),
    };
  }

  const missingSections: string[] = [];
  if (!hasSummary) missingSections.push("Professional summary / objective");
  if (!hasEducation) missingSections.push("Education");
  if (!hasSkillsSection) missingSections.push("Skills");
  if (!hasExperienceSection && !hasInternships) missingSections.push("Experience or internships");
  if (!hasProjects) missingSections.push("Projects");

  const readinessChecks: ReadinessCheckItem[] = [
    {
      id: "contact",
      label: "Contact information",
      status: detectedEmail && detectedPhone ? (detectedLinks ? "strong" : "needs_work") : "missing",
      finding: `Email: ${detectedEmail ? "found" : "missing"} · Phone: ${detectedPhone ? "found" : "missing"} · Links: ${detectedLinks ? "found" : "missing"}`,
      recommendation:
        detectedEmail && detectedPhone && detectedLinks
          ? "Core contact details and links are clearly readable as plain text."
          : "Include a plain-text email, Indian mobile number, and LinkedIn/GitHub/portfolio link in the header.",
    },
    {
      id: "summary",
      label: "Professional summary",
      status: hasSummary ? "strong" : "missing",
      finding: hasSummary ? "Summary/objective heading detected." : "No summary/objective section heading detected.",
      recommendation: hasSummary
        ? "Keep it to 2–3 lines focused on your degree/experience and target role."
        : "Add a short 2–3 line summary stating your background, core skills, and target role.",
    },
    {
      id: "education",
      label: "Education",
      status: hasEducation ? "strong" : "missing",
      finding: hasEducation
        ? `Education details found${yearMatches.length ? ` (years noted: ${yearMatches.slice(-3).join(", ")})` : ""}.`
        : "Education section was not clearly detected.",
      recommendation: hasEducation
        ? "Ensure degree, branch, college, graduation year, and CGPA/% (if strong/requested) are stated clearly."
        : "Add degree, branch, institution, and graduation year (commonly checked in Indian campus/fresher drives).",
    },
    {
      id: "skills",
      label: "Skills",
      status: hasSkillsSection && detectedSkills.length >= 4 ? "strong" : detectedSkills.length > 0 ? "needs_work" : "missing",
      finding: `${detectedSkills.length} recognizable skill keyword(s) detected${hasSkillsSection ? " with a dedicated section." : " (no clear Skills heading)."}`,
      recommendation:
        hasSkillsSection && detectedSkills.length >= 4
          ? "Group skills cleanly (Languages, Frameworks, Tools, Domain) and only list skills you can defend in interviews."
          : "Create a clear Skills heading listing specific languages, frameworks, tools, or domain competencies.",
    },
    {
      id: "experience",
      label: "Experience / Internships",
      status: hasExperienceSection || hasInternships ? "strong" : "missing",
      finding: `Experience heading: ${hasExperienceSection ? "yes" : "no"} · Internship mention: ${hasInternships ? "yes" : "no"}`,
      recommendation:
        hasExperienceSection || hasInternships
          ? "Lead each bullet with an action verb and mention measurable impact or concrete tools."
          : "If you are a fresher, highlight internships, industrial training, labs, or volunteer work clearly.",
    },
    {
      id: "projects",
      label: "Projects",
      status: hasProjects ? "strong" : "needs_work",
      finding: hasProjects ? "Projects heading detected." : "No dedicated Projects heading detected.",
      recommendation: hasProjects
        ? "Include problem solved, stack used, your role, and live/repo link when public."
        : "Adding 2–3 relevant projects strongly helps freshers and career-switchers show practical ability.",
    },
    {
      id: "formatting",
      label: "Formatting & structure",
      status: formattingIssues.length === 0 ? "strong" : "needs_work",
      finding:
        formattingIssues.length === 0
          ? "No major plain-text formatting flags detected."
          : `${formattingIssues.length} formatting observation(s) flagged.`,
      recommendation:
        formattingIssues[0] ??
        "Stick to simple single-column headings, consistent dates, and clean bullet points.",
    },
    {
      id: "readability",
      label: "Readability & impact phrasing",
      status:
        actionVerbHits.length >= 4 && metricHits.length >= 2 && unclearDescriptions.length === 0
          ? "strong"
          : "needs_work",
      finding: `${actionVerbHits.length} action verb(s) · ${metricHits.length} quantified detail(s) · ${unclearDescriptions.length} vague phrase(s).`,
      recommendation:
        metricHits.length < 2
          ? "Add concrete numbers where truthful (e.g., latency reduced, records processed, team size)."
          : unclearDescriptions.length > 0
            ? "Replace vague openers listed below with specific verbs and outcomes."
            : "Strong action-oriented phrasing detected.",
    },
    {
      id: "keywords",
      label: "Job-description keyword alignment",
      status: !comparison
        ? "needs_work"
        : comparison.jobSkillsDetected.length === 0
          ? "needs_work"
          : comparison.missingSkills.length === 0
            ? "strong"
            : "needs_work",
      finding: !comparison
        ? "Paste a target job description to compare explicit keyword overlap."
        : comparison.jobSkillsDetected.length === 0
          ? "No dictionary skills detected in the pasted job description."
          : `${comparison.matchingSkills.length} of ${comparison.jobSkillsDetected.length} detected JD skill(s) appear in your resume.`,
      recommendation: !comparison
        ? "Compare against a specific role before tailoring honest wording."
        : comparison.missingSkills.length > 0
          ? "Only add missing skills you genuinely have experience with; treat the rest as a learning plan."
          : "All detected dictionary keywords from the JD appear in your resume.",
    },
  ];

  return {
    wordCount: words.length,
    lineCount: lines.length,
    detectedSkills,
    detectedEmail,
    detectedPhone,
    detectedLinks,
    estimatedExperienceText,
    detectedGraduationYears: yearMatches,
    readinessChecks,
    missingSections,
    formattingIssues,
    unclearDescriptions: unclearDescriptions.slice(0, 12),
    comparison,
    mode: "heuristic",
    aiStatusNote:
      "Deterministic heuristic recommendations computed locally in your browser. Your resume text is never uploaded to external AI services. Results never guarantee ATS passage or employer shortlisting.",
  };
}
