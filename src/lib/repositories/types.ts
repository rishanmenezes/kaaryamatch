import type {
  Category,
  CompanyDirectoryItem,
  CompanyProfileView,
  DataSourceMode,
  HiringEventType,
  HiringEventView,
  JobSource,
  Location,
  OpportunityCardView,
  OpportunityDetailView,
  PaginatedResult,
  Skill,
} from "@/types/domain";
import type { OpportunityQuery } from "@/lib/filters";
import type {
  CandidatePreferences,
  PersonalizedMode,
} from "@/lib/candidate/preferences";
import type { OpportunityMatchEvaluation } from "@/lib/candidate/matching-engine";
import type { FullCatalogMatchSummary } from "@/lib/candidate/catalog-matcher";

export interface PersonalizedMatchRequest {
  preferences: CandidatePreferences;
  mode: PersonalizedMode;
  query: OpportunityQuery;
  page: number;
  pageSize: number;
  hasActiveSearchFilters: boolean;
}

export interface PersonalizedMatchResult {
  items: OpportunityCardView[];
  evaluationsById: Record<string, OpportunityMatchEvaluation>;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  summary: FullCatalogMatchSummary;
}

export interface OpportunityRepository {
  search(query: OpportunityQuery): Promise<PaginatedResult<OpportunityCardView>>;
  matchPersonalized(
    request: PersonalizedMatchRequest
  ): Promise<PersonalizedMatchResult>;
  getBySlug(slug: string): Promise<OpportunityDetailView | null>;
  getLatest(limit: number): Promise<OpportunityCardView[]>;
  getRecentlyAdded(limit: number): Promise<OpportunityCardView[]>;
  getUpcomingDeadlines(limit: number): Promise<OpportunityCardView[]>;
  listAllSlugs(): Promise<string[]>;
}

export interface CompanyRepository {
  list(params?: {
    q?: string;
    sector?: string;
  }): Promise<CompanyDirectoryItem[]>;
  getBySlug(slug: string): Promise<CompanyProfileView | null>;
  getFeatured(limit: number): Promise<CompanyDirectoryItem[]>;
  listAllSlugs(): Promise<string[]>;
}

export interface HiringEventRepository {
  list(params?: {
    eventType?: HiringEventType | "";
    locationSlug?: string;
  }): Promise<HiringEventView[]>;
  getUpcoming(limit: number): Promise<HiringEventView[]>;
}

export interface ReferenceDataRepository {
  getLocations(): Promise<Location[]>;
  getCategories(): Promise<Category[]>;
  getSources(): Promise<JobSource[]>;
  getSkills(): Promise<Skill[]>;
}

export interface DataContext {
  mode: DataSourceMode;
  isSampleMode: boolean;
  opportunities: OpportunityRepository;
  companies: CompanyRepository;
  events: HiringEventRepository;
  reference: ReferenceDataRepository;
}
