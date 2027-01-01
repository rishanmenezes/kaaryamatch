import { siteConfig } from "@/config/site";
import type { Location } from "@/types/domain";
import type {
  CompanyRepository,
  DataContext,
  HiringEventRepository,
  OpportunityRepository,
  ReferenceDataRepository,
} from "@/lib/repositories/types";

const REGION_BY_SLUG: Record<string, Location["region"]> = {
  bengaluru: "South",
  hyderabad: "South",
  chennai: "South",
  kochi: "South",
  coimbatore: "South",
  pune: "West",
  mumbai: "West",
  ahmedabad: "West",
  "delhi-ncr": "North",
  noida: "North",
  gurugram: "North",
  jaipur: "North",
  kolkata: "East",
  guwahati: "North-East",
  shillong: "North-East",
  duliajan: "North-East",
  indore: "Central",
  "remote-india": "Pan-India",
};

const staticLocations: Location[] = siteConfig.popularLocations.map((loc, index) => ({
  id: `loc-${index + 1}`,
  slug: loc.slug,
  city: loc.name,
  state: loc.state,
  country: "IN",
  region: REGION_BY_SLUG[loc.slug] ?? "Pan-India",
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
  async searchNearby(request) {
    return {
      nearby: {
        items: [],
        total: 0,
        page: 1,
        pageSize: request.pageSize,
        totalPages: 0,
      },
      remote: { items: [], total: 0 },
      radiusKm: request.radiusKm,
      missingCoordsCount: 0,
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
    opportunities: emptyOpportunities,
    companies: emptyCompanies,
    events: emptyEvents,
    reference: staticReference,
  };
}
