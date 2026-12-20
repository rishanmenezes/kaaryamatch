import type { Metadata } from "next";
import { SavedHubClient } from "@/components/opportunities/saved-hub-client";

export const metadata: Metadata = {
  title: "Saved Hub",
  description:
    "View your saved jobs, saved searches, recently viewed listings, and followed companies.",
  robots: { index: false, follow: false },
};

export default function SavedHubPage() {
  return <SavedHubClient />;
}
