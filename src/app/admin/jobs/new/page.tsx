import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAdminPageAccess } from "@/lib/admin-auth";
import { getAdminReferenceBundle } from "@/lib/repositories/admin-repository";
import { AdminShell } from "@/components/admin/admin-shell";
import { OpportunityForm } from "@/components/admin/opportunity-form";

export const dynamic = "force-dynamic";

export default async function AdminNewJobPage() {
  const { session, supabase } = await requireAdminPageAccess([
    "super_admin",
    "curator",
  ]);
  const reference = await getAdminReferenceBundle(supabase);

  return (
    <AdminShell email={session.email} role={session.role}>
      <Link
        href="/admin/jobs"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground-muted hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Back to jobs</span>
      </Link>

      <div className="mt-4">
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-foreground">
          New opportunity
        </h1>
        <p className="mt-1 text-sm text-foreground-muted">
          Double-check all details, source attribution, and the official
          application link before posting. Published listings appear live
          immediately.
        </p>
      </div>

      <div className="mt-6">
        <OpportunityForm reference={reference} />
      </div>
    </AdminShell>
  );
}
