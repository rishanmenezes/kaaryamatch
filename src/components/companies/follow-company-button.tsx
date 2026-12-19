"use client";

import { Bell, BellRing } from "lucide-react";
import type { SectorType } from "@/types/domain";
import { useCandidateWorkspace } from "@/components/opportunities/candidate-workspace-provider";
import { Button } from "@/components/ui/button";

interface FollowCompanyButtonProps {
  company: {
    id: string;
    slug: string;
    name: string;
    industry: string;
    sector: SectorType;
    logoUrl?: string | null;
    headquartersCity: string;
    headquartersState: string;
    isSample: boolean;
  };
}

export function FollowCompanyButton({ company }: FollowCompanyButtonProps) {
  const { isFollowingCompany, toggleFollowCompany } = useCandidateWorkspace();
  const following = isFollowingCompany(company.id);

  return (
    <Button
      type="button"
      variant={following ? "accent" : "outline"}
      size="sm"
      aria-pressed={following}
      onClick={() => toggleFollowCompany(company)}
      title={
        following
          ? "Following locally on this device — click to unfollow"
          : "Follow company locally (no account required)"
      }
    >
      {following ? (
        <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <Bell className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      <span>{following ? "Following" : "Follow company"}</span>
    </Button>
  );
}
