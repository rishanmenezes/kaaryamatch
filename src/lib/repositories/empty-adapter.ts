import { siteConfig } from "@/config/site";
import type { Location } from "@/types/domain";
import type {
  CompanyRepository,
  DataContext,
  HiringEventRepository,
  OpportunityRepository,
  ReferenceDataRepository,
} from "@/lib/repositories/types";

const staticLocations: Location[] = siteConfig.popularLocations.map((loc, index) => ({
  id: `loc-${index + 1}`,
  slug: loc.slug,
  city: loc.name,
  state: loc.state,
  country: "IN",
  region: loc.slug === "remote-india" ? "Pan-India" : "South",
  isRemoteProxy: loc.slug === "remote-india",
}));

const emptyOpportunities: OpportunityRepository = {
  async search(query) {
    return {
      items: [],
      total: 0,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: 0,
    };
  },
  async matchPersonalized(request) {
    return {
      items: [],
      evaluationsById: {},
      page: 1,
      pageSize: request.pageSize,
      total: 0,
      totalPages: 0,
      summary: {
        scope: request.hasActiveSearchFilters ? "filtered_database" : "full_database",
        totalPublished: 0,
        totalEvaluated: 0,
        truncated: false,
        likelyEligibleCount: 0,
        potentialMatchCount: 0,
        doesNotMatchCount: 0,
        incompleteEligibilityCount: 0,
        totalMatched: 0,
      },
    };
  },
  async getBySlug() {
    return null;
  },
  async getLatest() {
    return [];
  },
  async getRecentlyAdded() {
    return [];
  },
  async getUpcomingDeadlines() {
    return [];
  },
  async listAllSlugs() {
    return [];
  },
};

const emptyCompanies: CompanyRepository = {
  async list() {
    return [];
  },
  async getBySlug() {
    return null;
  },
  async getFeatured() {
    return [];
  },
  async listAllSlugs() {
    return [];
  },
};

const emptyEvents: HiringEventRepository = {
  async list() {
    return [];
  },
  async getUpcoming() {
    return [];
  },
};

const staticReference: ReferenceDataRepository = {
  async getLocations() {
    return staticLocations;
  },
  async getCategories() {
    return [];
  },
  async getSources() {
    return [];
  },
  async getSkills() {
    return [];
  },
};

export function createEmptyDataContext(): DataContext {
  return {
    mode: "empty",
    isSampleMode: false,
    opportunities: emptyOpportunities,
    companies: emptyCompanies,
    events: emptyEvents,
    reference: staticReference,
  };
}
