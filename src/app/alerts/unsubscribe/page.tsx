import type { Metadata } from "next";
import { AlertUnsubscribeClient } from "@/components/alerts/alert-unsubscribe-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Unsubscribe from Email Alerts",
  robots: { index: false, follow: false },
};

export default async function AlertUnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const sp = await searchParams;
  return <AlertUnsubscribeClient token={typeof sp.token === "string" ? sp.token : ""} />;
}
