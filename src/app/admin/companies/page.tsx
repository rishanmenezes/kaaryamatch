import Link from "next/link";
import { Pencil, Plus, Search } from "lucide-react";
import { requireAdminPageAccess } from "@/lib/admin-auth";
import { listAdminCompanies } from "@/lib/repositories/admin-repository";
import { sectorLabels } from "@/lib/formatters";
import { AdminShell } from "@/components/admin/admin-shell";
import { CompanyLogo } from "@/components/shared/company-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function AdminCompaniesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { session, supabase } = await requireAdminPageAccess();
  const params = await searchParams;
  const q = params.q?.trim() ?? "";

  const companies = await listAdminCompanies(supabase, q);

  return (
    <AdminShell email={session.email} role={session.role}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-foreground">
            Companies
          </h1>
          <p className="mt-1 text-sm text-foreground-muted">
            Manage verified employer records, logos, career portals, and Indian
            office hubs.
          </p>
        </div>

        <Button asChild size="sm">
          <Link href="/admin/companies/new">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add company</span>
          </Link>
        </Button>
      </div>

      <form action="/admin/companies" method="GET" className="mt-5 flex items-center gap-2">
        <div className="relative flex-1 max-w-sm">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-foreground-subtle"
            aria-hidden="true"
          />
          <input
            name="q"
            type="search"
            aria-label="Search companies by name, industry, or headquarters"
            defaultValue={q}
            placeholder="Search company, industry, or HQ..."
            className="h-9 w-full rounded-md border border-border-strong bg-surface pl-8 pr-3 text-xs text-foreground"
          />
        </div>
        <Button type="submit" variant="outline" size="sm">
          Filter
        </Button>
      </form>

      <div className="mt-5 overflow-hidden rounded-lg border border-border bg-surface">
        {companies.length === 0 ? (
          <div className="px-4 py-12 text-center text-sm text-foreground-subtle">
            No companies added yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted/60 text-xs uppercase tracking-wider text-foreground-subtle">
                <tr>
                  <th className="px-4 py-3 font-semibold">Company</th>
                  <th className="px-4 py-3 font-semibold">Sector</th>
                  <th className="px-4 py-3 font-semibold">HQ</th>
                  <th className="px-4 py-3 font-semibold">Listings</th>
                  <th className="px-4 py-3 font-semibold">Verified</th>
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {companies.map((company) => (
                  <tr key={company.id} className="hover:bg-surface-muted/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <CompanyLogo
                          name={company.name}
                          logoUrl={company.logoUrl}
                          size="sm"
                        />
                        <div>
                          <Link
                            href={`/admin/companies/${company.id}/edit`}
                            className="font-medium text-foreground hover:text-accent hover:underline"
                          >
                            {company.name}
                          </Link>
                          <p className="text-xs text-foreground-subtle">
                            {company.industry}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="outline">
                        {sectorLabels[company.sector]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-foreground-muted">
                      {company.headquartersCity}, {company.headquartersState}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-xs text-foreground-muted">
                      {company.opportunityCount}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={company.isVerified ? "accent" : "neutral"}>
                        {company.isVerified ? "Verified" : "Pending"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button asChild variant="ghost" size="icon">
                        <Link
                          href={`/admin/companies/${company.id}/edit`}
                          aria-label={`Edit ${company.name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
