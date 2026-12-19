import type { Metadata } from "next";
import { AlertVerifyClient } from "@/components/alerts/alert-verify-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Verify Email Alerts",
  robots: { index: false, follow: false },
};

export default async function AlertVerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const sp = await searchParams;
  return <AlertVerifyClient token={typeof sp.token === "string" ? sp.token : ""} />;
}
