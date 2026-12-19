import type { Metadata } from "next";
import { SavedHubClient } from "@/components/opportunities/saved-hub-client";

export const metadata: Metadata = {
  title: "Saved Hub",
  description:
    "View your locally saved jobs, saved searches, recently viewed listings, and followed companies without creating an account.",
  robots: { index: false, follow: false },
};

export default function SavedHubPage() {
  return <SavedHubClient />;
}
