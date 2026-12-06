/** Every project row and card renders from this shape. */
export interface Project {
  repoId: number;
  fullName: string;
  owner: string;
  name: string;
  description: string | null;
  url: string;
  homepage: string | null;
  stars: number;
  starGrowth7d: number | null;
  forks: number;
  openIssues: number;
  language: string | null;
  license: string | null;
  topics: string[];
  pushedAt: number | null;
  archived: boolean;
  firstSeenAt: number;
  discoveredVia: string[];
  readmeLoaded: boolean;
  images: string[];
  rating: number | null;
  saved: boolean;
  hidden: boolean;
}

export interface TopicDoc {
  _id: string;
  slug: string;
  createdAt: number;
  lastSyncedAt?: number | null;
  lastSyncError?: string | null;
}

export interface DiscoveryData {
  repoIds: number[];
  remaining: number;
  catalogSize: number;
  rated: number;
}

export interface ProjectsData {
  items: Project[];
}

export interface LibraryData {
  items: Project[];
  total: number;
}

export interface StatsData {
  catalogSize: number;
  unseen: number;
  rated: number;
  saved: number;
  hidden: number;
  averageInterest: number | null;
  counts: Record<string, number>;
}

export interface CatalogData {
  items: Project[];
  total: number;
  rated: number;
  languages: { name: string; count: number }[];
  topics: { name: string; count: number }[];
}

export interface CollectionItem {
  _id: string;
  name: string;
  description: string | null;
  isPublic: boolean;
  repoIds: number[];
  count: number;
  updatedAt: number;
}

export interface SharedCollectionData {
  name: string;
  description: string | null;
  isPublic: boolean;
  ownerName: string;
  ownerUserId: string;
  items: Project[];
}

export interface PublicProfileData {
  isPublic: boolean;
  isOwner: boolean;
  name: string;
  bio: string | null;
  shelf: Project[];
  collections: {
    _id: string;
    name: string;
    description: string | null;
    count: number;
  }[];
}

export interface WrappedData {
  totalRated: number;
  saved: number;
  hidden: number;
  imported: number;
  averageInterest: number | null;
  topLanguage: string | null;
  topTopics: string[];
  totalStars: number;
  firstSighting: {
    fullName: string;
    value: number | null;
    at: number | null;
  } | null;
  topPick: { fullName: string; value: number | null } | null;
}

export type LibraryKind = "saved" | "rated" | "hidden";
