const configuredBrandName = process.env.NEXT_PUBLIC_BRAND_NAME?.trim();

const defaultSiteUrl =
  process.env.NODE_ENV === "production"
    ? "https://kaaryamatch.netlify.app"
    : "http://localhost:3000";

/**
 * Centralized product branding, SEO identity, and navigation configuration.
 */
export const siteConfig = {
  name:
    configuredBrandName && configuredBrandName.length > 0
      ? configuredBrandName
      : "KaaryaMatch",
  shortName: "KM",
  tagline: "Find the opportunities that match your career.",
  seoTitle:
    "India Jobs, Government Jobs, Internships & Apprenticeships | KaaryaMatch",
  description:
    "Discover government and private jobs, fresher vacancies, internships, apprenticeships, graduate programmes and walk-in opportunities across India. Explore source-linked opportunities and find roles that match your eligibility.",
  supportingMessage:
    "Government and private jobs, internships, apprenticeships and more — discover opportunities across India in one place.",
  url: process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "") || defaultSiteUrl,
  locale: "en_IN",
  country: "India",
  operator: {
    name: "Rishan Menezes",
    status:
      "Individual operator (not a registered company or incorporated business)",
    country: "India",
    contactEmail: "rishanmenezes05@gmail.com",
    grievanceOfficerName: "Rishan Menezes",
    grievanceEmail: "rishanmenezes05@gmail.com",
    legalLastUpdated: "20 December 2026",
  },
  primaryNav: [
    { label: "Jobs", href: "/jobs" },
    { label: "Internships", href: "/internships" },
    { label: "Off-Campus", href: "/off-campus" },
    { label: "Walk-Ins", href: "/walk-in-jobs" },
    { label: "Companies", href: "/companies" },
  ] as const,
  quickCategories: [
    {
      label: "Internships",
      description: "Paid, unpaid & academic internships",
      href: "/internships",
      key: "internship",
    },
    {
      label: "Fresher Jobs",
      description: "0–1 year & entry-level openings",
      href: "/jobs?experience=fresher",
      key: "fresher",
    },
    {
      label: "Off-Campus Drives",
      description: "Pooled & national hiring drives",
      href: "/off-campus",
      key: "off_campus",
    },
    {
      label: "Walk-In Interviews",
      description: "Scheduled in-person interview days",
      href: "/walk-in-jobs",
      key: "walk_in",
    },
  ] as const,
  secondaryQuickLinks: [
    { label: "Apprenticeships", href: "/jobs?employmentType=apprenticeship" },
    { label: "Graduate Trainees", href: "/jobs?employmentType=graduate_trainee" },
    { label: "Government & PSU", href: "/jobs?employmentType=government" },
    { label: "Campus Recruitment", href: "/jobs?employmentType=campus_drive" },
    { label: "Experienced Roles", href: "/jobs?experience=mid_2_5" },
  ] as const,
  footerDiscoveryLinks: [
    { label: "All Jobs", href: "/jobs" },
    { label: "Internships", href: "/internships" },
    { label: "Off-Campus Drives", href: "/off-campus" },
    { label: "Walk-In Interviews", href: "/walk-in-jobs" },
    { label: "Companies", href: "/companies" },
    { label: "Saved Hub", href: "/saved" },
  ] as const,
  footerPolicyLinks: [
    { label: "About", href: "/about" },
    { label: "Sources & Methodology", href: "/sources-and-methodology" },
    { label: "Privacy Policy", href: "/privacy" },
    { label: "Terms & Disclaimer", href: "/terms" },
  ] as const,
  popularLocations: [
    { slug: "bengaluru", name: "Bengaluru", state: "Karnataka" },
    { slug: "hyderabad", name: "Hyderabad", state: "Telangana" },
    { slug: "pune", name: "Pune", state: "Maharashtra" },
    { slug: "mumbai", name: "Mumbai", state: "Maharashtra" },
    { slug: "delhi-ncr", name: "Delhi NCR", state: "Delhi / NCR" },
    { slug: "chennai", name: "Chennai", state: "Tamil Nadu" },
    { slug: "noida", name: "Noida", state: "Uttar Pradesh" },
    { slug: "gurugram", name: "Gurugram", state: "Haryana" },
    { slug: "ahmedabad", name: "Ahmedabad", state: "Gujarat" },
    { slug: "kolkata", name: "Kolkata", state: "West Bengal" },
    { slug: "kochi", name: "Kochi", state: "Kerala" },
    { slug: "guwahati", name: "Guwahati", state: "Assam" },
    { slug: "shillong", name: "Shillong", state: "Meghalaya" },
    { slug: "duliajan", name: "Duliajan", state: "Assam" },
    { slug: "jaipur", name: "Jaipur", state: "Rajasthan" },
    { slug: "coimbatore", name: "Coimbatore", state: "Tamil Nadu" },
    { slug: "indore", name: "Indore", state: "Madhya Pradesh" },
    { slug: "remote-india", name: "Remote (India)", state: "Pan-India" },
  ] as const,
} as const;

export type SiteConfig = typeof siteConfig;
