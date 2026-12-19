import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAdminPageAccess } from "@/lib/admin-auth";
import { getAdminReferenceBundle } from "@/lib/repositories/admin-repository";
import { AdminShell } from "@/components/admin/admin-shell";
import { CompanyForm } from "@/components/admin/company-form";

export const dynamic = "force-dynamic";

export default async function AdminNewCompanyPage() {
  const { session, supabase } = await requireAdminPageAccess([
    "super_admin",
    "curator",
  ]);
  const reference = await getAdminReferenceBundle(supabase);

  return (
    <AdminShell email={session.email} role={session.role}>
      <Link
        href="/admin/companies"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground-muted hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Back to companies</span>
      </Link>

      <div className="mt-4">
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-foreground">
          Add company
        </h1>
        <p className="mt-1 text-sm text-foreground-muted">
          Create a verified employer profile before attaching opportunities.
        </p>
      </div>

      <div className="mt-6">
        <CompanyForm locations={reference.locations} />
      </div>
    </AdminShell>
  );
}
