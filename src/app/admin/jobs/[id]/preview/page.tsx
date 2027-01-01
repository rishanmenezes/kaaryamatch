import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Info } from "lucide-react";
import { requireAdminPageAccess } from "@/lib/admin-auth";
import {
  getAdminCompanyById,
  getAdminOpportunityById,
  getAdminReferenceBundle,
} from "@/lib/repositories/admin-repository";
import { statusLabels } from "@/lib/formatters";
import { JobDetailView } from "@/components/opportunities/job-detail-view";
import { CandidateWorkspaceProvider } from "@/components/opportunities/candidate-workspace-provider";
import type { OpportunityDetailView } from "@/types/domain";
import { AdminShell } from "@/components/admin/admin-shell";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function AdminJobPreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    notFound();
  }
  const { session, supabase } = await requireAdminPageAccess();

  const [record, reference] = await Promise.all([
    getAdminOpportunityById(supabase, id),
    getAdminReferenceBundle(supabase),
  ]);

  if (!record) notFound();

  const company = await getAdminCompanyById(supabase, record.companyId);
  if (!company) notFound();

  const locMap = new Map(reference.locations.map((l) => [l.id, l]));
  const skillMap = new Map(reference.skills.map((s) => [s.id, s]));
  const sourceMap = new Map(reference.sources.map((s) => [s.id, s]));
  const category =
    reference.categories.find((c) => c.id === record.categoryId) ?? null;

  const detail: OpportunityDetailView = {
    opportunity: {
      id: record.id,
      slug: record.slug,
      companyId: record.companyId,
      title: record.title,
      summary: record.summary,
      description: record.descriptionParagraphs,
      responsibilities: record.responsibilities,
      requiredSkillSlugs: record.requiredSkillIds
        .map((sid) => skillMap.get(sid)?.slug)
        .filter((slug): slug is string => Boolean(slug)),
      preferredSkillSlugs: record.preferredSkillIds
        .map((sid) => skillMap.get(sid)?.slug)
        .filter((slug): slug is string => Boolean(slug)),
      education: record.education.length > 0 ? record.education : null,
      acceptedBranches:
        record.acceptedBranches.length > 0 ? record.acceptedBranches : null,
      graduationBatches:
        record.graduationBatches.length > 0 ? record.graduationBatches : null,
      academicRequirements: record.academicRequirements,
      backlogPolicy: record.backlogPolicy,
      eligibilityNotes:
        record.eligibilityNotes.length > 0 ? record.eligibilityNotes : null,
      experienceBand: record.experienceBand as OpportunityDetailView["opportunity"]["experienceBand"],
      minExperienceYears: record.minExperienceYears,
      maxExperienceYears: record.maxExperienceYears,
      compensation: {
        kind: record.compensationKind as OpportunityDetailView["opportunity"]["compensation"]["kind"],
        currency: "INR",
        minAmount: record.compensationMin,
        maxAmount: record.compensationMax,
        fixedPayInr: record.fixedPayInr,
        variablePayInr: record.variablePayInr,
        period: record.compensationPeriod as OpportunityDetailView["opportunity"]["compensation"]["period"],
        notes: record.compensationNotes,
      },
      locationSlugs: [],
      workMode: record.workMode,
      employmentType: record.employmentType,
      categorySlug: category?.slug ?? "",
      status: record.status,
      applicationDeadline: record.applicationDeadline,
      originalPostedAt: record.originalPostedAt,
      applicationInstructions: record.applicationInstructions,
      officialApplicationUrl: record.officialApplicationUrl,
      vacancyCount: record.vacancyCount,
      firstDiscoveredAt: record.firstDiscoveredAt,
      lastVerifiedAt: record.lastVerifiedAt,
      needsReverification: record.needsReverification,
      verificationNotes: record.verificationNotes,
    },
    company,
    category,
    locations: record.locationIds
      .map((lid) => locMap.get(lid))
      .filter((l): l is NonNullable<typeof l> => Boolean(l)),
    requiredSkills: record.requiredSkillIds
      .map((sid) => skillMap.get(sid))
      .filter((s): s is NonNullable<typeof s> => Boolean(s)),
    preferredSkills: record.preferredSkillIds
      .map((sid) => skillMap.get(sid))
      .filter((s): s is NonNullable<typeof s> => Boolean(s)),
    sourceReferences: record.sourceReferences
      .map((ref) => {
        const source = sourceMap.get(ref.sourceId);
        if (!source) return null;
        return {
          id: ref.id,
          opportunityId: record.id,
          sourceId: ref.sourceId,
          externalJobId: ref.externalJobId,
          sourceUrl: ref.sourceUrl,
          applicationUrl: ref.applicationUrl,
          isPrimary: ref.isPrimary,
          sourcePostedAt: ref.sourcePostedAt,
          notes: ref.notes,
          discoveredAt: ref.discoveredAt,
          lastVerifiedAt: ref.lastVerifiedAt,
          source,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    statusHistory: record.statusHistory.map((h) => ({ ...h, reason: null })),
    relatedEvents: [],
    similarOpportunities: [],
  };

  return (
    <AdminShell email={session.email} role={session.role}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning-border bg-warning-soft px-4 py-3 text-xs text-warning">
        <span className="flex items-center gap-2 font-medium">
          <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Private Admin Preview — Status:{" "}
            <strong>{statusLabels[record.status]}</strong>. Drafts are never
            accessible on public routes.
          </span>
        </span>
        <Button asChild variant="outline" size="sm">
          <Link href={`/admin/jobs/${record.id}/edit`}>
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to editor</span>
          </Link>
        </Button>
      </div>

      <div className="rounded-lg border border-border bg-background">
        <CandidateWorkspaceProvider>
          <JobDetailView detail={detail} />
        </CandidateWorkspaceProvider>
      </div>
    </AdminShell>
  );
}
