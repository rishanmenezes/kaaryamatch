import "server-only";
import type { OpportunityQuery } from "@/lib/filters";
import type {
  Category,
  Company,
  JobSource,
  Location,
  Opportunity,
  OpportunityCardView,
  OpportunityDetailView,
  PaginatedResult,
  HydratedSourceReference,
} from "@/types/domain";
import type {
  DataContext,
  PersonalizedMatchRequest,
  PersonalizedMatchResult,
  NearbySearchRequest,
  NearbySearchResult,
} from "@/lib/repositories/types";

interface LeverPosting {
  id: string;
  text: string;
  hostedUrl?: string;
  applyUrl?: string;
  createdAt?: number | string | null;
  country?: string | null;
  workplaceType?: string | null;
  descriptionPlain?: string | null;
  categories?: {
    commitment?: string | null;
    department?: string | null;
    location?: string | null;
    team?: string | null;
    allLocations?: string[] | null;
  } | null;
  lists?: Array<{ text?: string; content?: string }>;
}

interface LiveBoard {
  slug: string;
  companyName: string;
  industry: string;
  boardUrl: string;
}

const BOARDS: LiveBoard[] = [
  {
    slug: "cred",
    companyName: "CRED",
    industry: "Financial Services",
    boardUrl: "https://jobs.lever.co/cred",
  },
  {
    slug: "meesho",
    companyName: "Meesho",
    industry: "E-Commerce & Technology",
    boardUrl: "https://jobs.lever.co/meesho",
  },
];

const locations: Location[] = [
  { id: "loc-bengaluru", slug: "bengaluru", city: "Bengaluru", state: "Karnataka", country: "IN", region: "South", isRemoteProxy: false },
  { id: "loc-hyderabad", slug: "hyderabad", city: "Hyderabad", state: "Telangana", country: "IN", region: "South", isRemoteProxy: false },
  { id: "loc-chennai", slug: "chennai", city: "Chennai", state: "Tamil Nadu", country: "IN", region: "South", isRemoteProxy: false },
  { id: "loc-jaipur", slug: "jaipur", city: "Jaipur", state: "Rajasthan", country: "IN", region: "North", isRemoteProxy: false },
  { id: "loc-mumbai", slug: "mumbai", city: "Mumbai", state: "Maharashtra", country: "IN", region: "West", isRemoteProxy: false },
  { id: "loc-delhi-ncr", slug: "delhi-ncr", city: "Delhi NCR", state: "Delhi / NCR", country: "IN", region: "North", isRemoteProxy: false },
  { id: "loc-pune", slug: "pune", city: "Pune", state: "Maharashtra", country: "IN", region: "West", isRemoteProxy: false },
  { id: "loc-remote-india", slug: "remote-india", city: "Remote (India)", state: "Pan-India", country: "IN", region: "Pan-India", isRemoteProxy: true },
];

const categories: Category[] = [
  { id: "cat-software-data", slug: "software-data", name: "Software & Data", description: "Software development, data, cloud, QA, and IT operations." },
  { id: "cat-banking-finance", slug: "banking-finance", name: "Banking & Finance", description: "Credit, risk, finance, insurance, and commercial banking." },
  { id: "cat-sales-marketing", slug: "sales-marketing", name: "Sales & Marketing", description: "Business development, growth, brand, and customer accounts." },
  { id: "cat-operations-supply", slug: "operations-supply", name: "Operations & Supply Chain", description: "Operations, logistics, fulfilment, and procurement." },
];

const leverSource: JobSource = {
  id: "src-lever-live",
  slug: "lever-live",
  name: "Lever public employer board",
  accessMethod: "public_api",
  sourceCategory: "lever",
  redistributionStatus: "public_api_permitted",
  websiteUrl: "https://www.lever.co",
  attributionLabel: "Published by employer on Lever",
  isActive: true,
};

let cache: { expiresAt: number; opportunities: Opportunity[] } | null = null;

function locationForText(text: string): Location[] {
  const normalized = text.toLowerCase();
  const matches = [
    ["bengaluru", "bengaluru"],
    ["bangalore", "bengaluru"],
    ["hyderabad", "hyderabad"],
    ["chennai", "chennai"],
    ["jaipur", "jaipur"],
    ["mumbai", "mumbai"],
    ["delhi", "delhi-ncr"],
    ["gurugram", "delhi-ncr"],
    ["noida", "delhi-ncr"],
    ["pune", "pune"],
  ] as const;
  const slugs = new Set<string>(
    matches
      .filter(([needle]) => normalized.includes(needle))
      .map(([, slug]) => slug)
  );
  if (normalized.includes("remote")) slugs.add("remote-india");
  if (slugs.size === 0) return [];
  return locations.filter((location) => slugs.has(location.slug));
}

function categoryForPosting(posting: LeverPosting, board: LiveBoard): Category {
  const text = `${posting.text} ${posting.categories?.department ?? ""} ${posting.categories?.team ?? ""}`.toLowerCase();
  if (board.slug === "meesho" && /(risk|credit|finance|financial)/.test(text)) return categories[1]!;
  if (/(engineer|software|data|developer|product|tech|risk & decision)/.test(text)) return categories[0]!;
  if (/(sales|marketing|growth|account)/.test(text)) return categories[2]!;
  if (/(operations|supply|logistics|collections|fulfilment)/.test(text)) return categories[3]!;
  return categories[0]!;
}

function postedTimestamp(posting: LeverPosting): string {
  if (typeof posting.createdAt === "number") return new Date(posting.createdAt).toISOString();
  if (typeof posting.createdAt === "string") {
    const parsed = Date.parse(posting.createdAt);
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString();
  }
  return new Date().toISOString();
}

async function fetchBoard(board: LiveBoard): Promise<LeverPosting[]> {
  try {
    const response = await fetch(
      `https://api.lever.co/v0/postings/${encodeURIComponent(board.slug)}?mode=json&limit=100`,
      { headers: { accept: "application/json" }, next: { revalidate: 300 } }
    );
    if (!response.ok) return [];
    const data = (await response.json()) as unknown;
    if (!Array.isArray(data)) return [];
    return data.filter((item): item is LeverPosting =>
      Boolean(item && typeof item === "object" && typeof (item as LeverPosting).id === "string" && typeof (item as LeverPosting).text === "string")
    );
  } catch {
    return [];
  }
}

async function getLiveOpportunities(): Promise<Opportunity[]> {
  if (cache && cache.expiresAt > Date.now()) return cache.opportunities;

  const results = await Promise.all(BOARDS.map(async (board) => {
    const postings = await fetchBoard(board);
    return postings
      .filter((posting) => (posting.country ?? "IN").toUpperCase() === "IN")
      .map((posting): Opportunity => {
        const locationText = [
          posting.categories?.location ?? "",
          ...(posting.categories?.allLocations ?? []),
        ].join(" ");
        const matchedLocations = locationForText(locationText);
        const postedAt = postedTimestamp(posting);
        const workMode = posting.workplaceType?.toLowerCase().includes("remote")
          ? "remote"
          : posting.workplaceType?.toLowerCase().includes("hybrid")
            ? "hybrid"
            : "on_site";
        const category = categoryForPosting(posting, board);

        return {
          id: `lever-${board.slug}-${posting.id}`,
          slug: `${board.slug}-${posting.id}`,
          companyId: `live-company-${board.slug}`,
          title: posting.text,
          summary: (posting.descriptionPlain ?? "Published employer listing. Apply only through the verified official posting.")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 280),
          description: [
            posting.descriptionPlain?.trim() || "Description supplied by the employer on its public careers board.",
          ],
          responsibilities: posting.lists?.find((list) => /what you will do|responsibil/i.test(list.text ?? ""))?.content
            ? [posting.lists.find((list) => /what you will do|responsibil/i.test(list.text ?? ""))?.content ?? ""]
            : [],
          requiredSkillSlugs: [],
          preferredSkillSlugs: [],
          education: null,
          graduationBatches: null,
          eligibilityNotes: null,
          experienceBand: "any",
          minExperienceYears: null,
          maxExperienceYears: null,
          compensation: {
            kind: "undisclosed",
            currency: "INR",
            minAmount: null,
            maxAmount: null,
            period: null,
            notes: "Not disclosed on the employer source.",
          },
          locationSlugs: matchedLocations.map((location) => location.slug),
          workMode,
          employmentType: "full_time",
          categorySlug: category.slug,
          status: "published",
          applicationDeadline: null,
          applicationInstructions: [
            "Apply through the employer's official Lever posting.",
            "Review location, eligibility, compensation, and closing status directly on the source before applying.",
          ],
          officialApplicationUrl: posting.applyUrl ?? posting.hostedUrl ?? board.boardUrl,
          vacancyCount: null,
          originalPostedAt: postedAt,
          firstDiscoveredAt: postedAt,
          lastVerifiedAt: new Date().toISOString(),
          needsReverification: false,
        };
      });
  }));

  const opportunities = results.flat();
  cache = { expiresAt: Date.now() + 5 * 60 * 1000, opportunities };
  return opportunities;
}

function getCompany(opportunity: Opportunity): Company {
  const board = BOARDS.find((item) => opportunity.companyId === `live-company-${item.slug}`);
  if (!board) throw new Error("Unknown live opportunity company");
  return {
    id: board.slug,
    slug: `live-${board.slug}`,
    name: board.companyName,
    sector: board.slug === "cred" ? "private" : "private",
    industry: board.industry,
    description: `Verified public careers board postings sourced from ${board.companyName}.`,
    headquartersCity: board.slug === "cred" ? "Bengaluru" : "Bengaluru",
    headquartersState: "Karnataka",
    officeLocationSlugs: ["bengaluru"],
    companySizeLabel: null,
    careersUrl: board.boardUrl,
    websiteUrl: board.boardUrl,
    isVerified: true,
  };
}

async function toCard(opportunity: Opportunity): Promise<OpportunityCardView> {
  const company = getCompany(opportunity);
  const category = categories.find((item) => item.slug === opportunity.categorySlug) ?? null;
  const matchedLocations = locations.filter((location) => opportunity.locationSlugs.includes(location.slug));
  const source: HydratedSourceReference = {
    id: `source-ref-${opportunity.id}`,
    opportunityId: opportunity.id,
    sourceId: leverSource.id,
    externalJobId: opportunity.id.replace(/^lever-[^-]+-/, ""),
    sourceUrl: opportunity.officialApplicationUrl ?? leverSource.websiteUrl,
    applicationUrl: opportunity.officialApplicationUrl ?? leverSource.websiteUrl,
    isPrimary: true,
    sourcePostedAt: opportunity.originalPostedAt ?? null,
    discoveredAt: opportunity.firstDiscoveredAt,
    lastVerifiedAt: opportunity.lastVerifiedAt,
    source: leverSource,
  };

  return {
    id: opportunity.id,
    slug: opportunity.slug,
    title: opportunity.title,
    summary: opportunity.summary,
    company: {
      id: company.id,
      slug: company.slug,
      name: company.name,
      industry: company.industry,
      sector: company.sector,
      logoUrl: company.logoUrl,
      isVerified: company.isVerified,
    },
    category,
    locations: matchedLocations,
    workMode: opportunity.workMode,
    employmentType: opportunity.employmentType,
    experienceBand: opportunity.experienceBand,
    minExperienceYears: opportunity.minExperienceYears,
    maxExperienceYears: opportunity.maxExperienceYears,
    graduationBatches: opportunity.graduationBatches,
    education: opportunity.education,
    compensation: opportunity.compensation,
    requiredSkills: [],
    preferredSkills: [],
    status: opportunity.status,
    applicationDeadline: opportunity.applicationDeadline,
    originalPostedAt: opportunity.originalPostedAt,
    firstDiscoveredAt: opportunity.firstDiscoveredAt,
    lastVerifiedAt: opportunity.lastVerifiedAt,
    primarySource: source,
    sourceCount: 1,
    sourceNames: [leverSource.name],
    sourceLinks: [{
      id: source.id,
      sourceSlug: leverSource.slug,
      sourceName: leverSource.name,
      sourceUrl: source.sourceUrl,
      applicationUrl: source.applicationUrl,
      isPrimary: true,
    }],
    officialApplicationUrl: opportunity.officialApplicationUrl,
    needsReverification: false,
  };
}

function paginate<T>(items: T[], page: number, pageSize: number): PaginatedResult<T> {
  const safePage = Math.max(1, page);
  const safeSize = Math.max(1, pageSize);
  const start = (safePage - 1) * safeSize;
  return {
    items: items.slice(start, start + safeSize),
    total: items.length,
    page: safePage,
    pageSize: safeSize,
    totalPages: Math.ceil(items.length / safeSize),
  };
}

export function createLivePublicDataContext(): DataContext {
  const opportunityRepository = {
    async search(query: OpportunityQuery) {
      const all = await getLiveOpportunities();
      let filtered = all;
      if (query.q) {
        const needle = query.q.toLowerCase();
        filtered = filtered.filter((item) =>
          `${item.title} ${item.summary}`.toLowerCase().includes(needle)
        );
      }
      if (query.locations.length) {
        filtered = filtered.filter((item) =>
          item.locationSlugs.some((slug) => query.locations.includes(slug))
        );
      }
      if (query.category) {
        filtered = filtered.filter((item) => item.categorySlug === query.category);
      }
      if (query.workModes.length) {
        filtered = filtered.filter((item) => query.workModes.includes(item.workMode));
      }
      if (query.employmentTypes.length) {
        filtered = filtered.filter((item) => query.employmentTypes.includes(item.employmentType));
      }
      filtered = [...filtered].sort((a, b) =>
        query.sort === "recent"
          ? (b.originalPostedAt ?? "").localeCompare(a.originalPostedAt ?? "")
          : a.title.localeCompare(b.title)
      );
      const cards = await Promise.all(filtered.map(toCard));
      return paginate(cards, query.page, query.pageSize);
    },
    async searchNearby(request: NearbySearchRequest): Promise<NearbySearchResult> {
      void request;
      return {
        nearby: { items: [], total: 0, page: 1, pageSize: 8, totalPages: 0 },
        remote: { items: [], total: 0 },
        radiusKm: 25,
        missingCoordsCount: 0,
        unavailableReason: "Nearby radius search requires a connected database.",
      };
    },
    async matchPersonalized(request: PersonalizedMatchRequest): Promise<PersonalizedMatchResult> {
      const result = await this.search(request.query);
      return {
        items: result.items,
        evaluationsById: {},
        page: result.page,
        pageSize: result.pageSize,
        total: result.total,
        totalPages: result.totalPages,
        summary: {
          scope: "filtered_database",
          totalPublished: result.total,
          totalEvaluated: result.items.length,
          truncated: false,
          likelyEligibleCount: 0,
          potentialMatchCount: result.items.length,
          doesNotMatchCount: 0,
          incompleteEligibilityCount: result.items.length,
          totalMatched: result.items.length,
        },
      };
    },
    async getBySlug(slug: string): Promise<OpportunityDetailView | null> {
      const opportunity = (await getLiveOpportunities()).find((item) => item.slug === slug);
      if (!opportunity) return null;
      const company = getCompany(opportunity);
      const category = categories.find((item) => item.slug === opportunity.categorySlug) ?? null;
      const card = await toCard(opportunity);
      const source = card.primarySource;
      return {
        opportunity,
        company,
        category,
        locations: locations.filter((location) => opportunity.locationSlugs.includes(location.slug)),
        requiredSkills: [],
        preferredSkills: [],
        sourceReferences: source ? [source] : [],
        statusHistory: [],
        relatedEvents: [],
        similarOpportunities: [],
      };
    },
    async getLatest(limit: number) {
      const all = await getLiveOpportunities();
      const sorted = [...all].sort((a, b) =>
        b.firstDiscoveredAt.localeCompare(a.firstDiscoveredAt)
      );
      return Promise.all(sorted.slice(0, limit).map(toCard));
    },
    async getRecentlyAdded(limit: number) {
      return this.getLatest(limit);
    },
    async getUpcomingDeadlines() {
      return [];
    },
    async listAllSlugs() {
      return (await getLiveOpportunities()).map((item) => item.slug);
    },
  };

  return {
    mode: "live",
    opportunities: opportunityRepository,
    companies: {
      async list(params) {
        const opportunities = await getLiveOpportunities();
        const directory = BOARDS.map((board) => {
          const company = getCompany({
            companyId: `live-company-${board.slug}`,
          } as Opportunity);
          const officeLocations = locations.filter((location) =>
            opportunities.some((item) =>
              item.companyId === `live-company-${board.slug}` &&
              item.locationSlugs.includes(location.slug)
            )
          );
          return {
            company,
            officeLocations,
            activeOpportunityCount: opportunities.filter((item) => item.companyId === `live-company-${board.slug}`).length,
            upcomingEventCount: 0,
            industries: [board.industry],
          };
        }).filter((item) => item.activeOpportunityCount > 0);
        const needle = params?.q?.trim().toLowerCase() ?? "";
        const filtered = directory.filter((item) => {
          if (params?.sector && item.company.sector !== params.sector) return false;
          if (!needle) return true;
          const officeText = item.officeLocations
            .map((location) => `${location.city} ${location.state} ${location.region}`)
            .join(" ");
          return `${item.company.name} ${item.company.industry} ${item.company.headquartersCity} ${item.company.headquartersState} ${officeText}`
            .toLowerCase()
            .includes(needle);
        });
        return filtered.sort((a, b) =>
          params?.sort === "name"
            ? a.company.name.localeCompare(b.company.name)
            : b.activeOpportunityCount - a.activeOpportunityCount ||
              a.company.name.localeCompare(b.company.name)
        );
      },
      async getBySlug(slug: string) {
        const board = BOARDS.find((item) => `live-${item.slug}` === slug);
        if (!board) return null;
        const opportunities = await getLiveOpportunities();
        const matching = opportunities.filter((item) => item.companyId === `live-company-${board.slug}`);
        const cards = await Promise.all(matching.map(toCard));
        const company = getCompany({ companyId: `live-company-${board.slug}` } as Opportunity);
        return {
          company,
          officeLocations: locations.filter((location) =>
            matching.some((item) => item.locationSlugs.includes(location.slug))
          ),
          opportunities: cards,
          upcomingEvents: [],
        };
      },
      async getFeatured(limit: number) {
        const directory = await this.list();
        return directory.slice(0, limit);
      },
      async listAllSlugs() {
        const opportunities = await getLiveOpportunities();
        return BOARDS
          .filter((board) => opportunities.some((item) => item.companyId === `live-company-${board.slug}`))
          .map((board) => `live-${board.slug}`);
      },
    },
    events: {
      async list() { return []; },
      async getUpcoming() { return []; },
    },
    reference: {
      async getLocations() { return locations; },
      async getCategories() { return categories; },
      async getSources() { return [leverSource]; },
      async getSkills() { return []; },
    },
  };
}
