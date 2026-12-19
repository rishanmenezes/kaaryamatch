import type { Metadata } from "next";
import { getDataContext } from "@/lib/repositories";
import { getAlertServiceStatus } from "@/lib/notifications/supabase-store";
import { AlertsSubscribeClient } from "@/components/alerts/alerts-subscribe-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Email Job Alerts",
  description:
    "Optional double-opt-in email job alerts for Indian opportunities. No candidate registration or account required.",
  alternates: { canonical: "/alerts" },
};

export default async function AlertsPage() {
  const ctx = getDataContext();
  const [locations, categories] = await Promise.all([
    ctx.reference.getLocations(),
    ctx.reference.getCategories(),
  ]);
  const status = getAlertServiceStatus();

  return (
    <AlertsSubscribeClient
      locations={locations.map((l) => ({ slug: l.slug, city: l.city, state: l.state }))}
      categories={categories.map((c) => ({ slug: c.slug, name: c.name }))}
      serviceRoleReady={status.serviceRoleReady}
      emailProviderReady={status.emailProviderReady}
    />
  );
}
