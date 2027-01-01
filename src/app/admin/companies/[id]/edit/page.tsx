import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { requireAdminPageAccess } from "@/lib/admin-auth";
import {
  getAdminCompanyById,
  getAdminReferenceBundle,
} from "@/lib/repositories/admin-repository";
import { AdminShell } from "@/components/admin/admin-shell";
import { CompanyForm } from "@/components/admin/company-form";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function AdminEditCompanyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    notFound();
  }
  const { session, supabase } = await requireAdminPageAccess();

  const [company, reference] = await Promise.all([
    getAdminCompanyById(supabase, id),
    getAdminReferenceBundle(supabase),
  ]);

  if (!company) notFound();

  return (
    <AdminShell email={session.email} role={session.role}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admin/companies"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground-muted hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to companies</span>
        </Link>

        <Button asChild variant="outline" size="sm">
          <Link href={`/companies/${company.slug}`} target="_blank" rel="noopener noreferrer">
            <span>View public profile</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </Button>
      </div>

      <h1 className="mt-4 text-2xl font-semibold tracking-[-0.025em] text-foreground">
        Edit {company.name}
      </h1>

      <div className="mt-6">
        <CompanyForm initial={company} locations={reference.locations} />
      </div>
    </AdminShell>
  );
}
