import type { Metadata } from "next";
import { AlertManageClient } from "@/components/alerts/alert-manage-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Manage Email Alerts",
  robots: { index: false, follow: false },
};

export default async function AlertManagePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const sp = await searchParams;
  return <AlertManageClient token={typeof sp.token === "string" ? sp.token : ""} />;
}
