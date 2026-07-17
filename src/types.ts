export interface CrunchyrollSearchResult {
  url: string;
  title?: string;
}

export interface CrunchyrollMetadata extends CrunchyrollSearchResult {
  description?: string;
  genres: string[];
  seriesLogo?: string;
  heroImage?: string;
}

export interface AniListMetadata {
  title: string;
  alternativeTitles: string[];
  description?: string;
  genres: string[];
  coverImage?: string;
  bannerImage?: string;
  aniListUrl?: string;
  episodes?: number;
  seasonYear?: number;
  averageScore?: number;
}

export interface AnimeSummary {
  title: string;
  description: string;
  genres: string[];
  crunchyrollUrl?: string;
  aniListUrl?: string;
  seriesLogo?: string;
  heroImage?: string;
  coverImage?: string;
  episodes?: number;
  seasonYear?: number;
  averageScore?: number;
  sources: string[];
}
