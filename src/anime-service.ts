import { searchAniList } from "./anilist.js";
import {
  fetchCrunchyrollMetadata,
  normalizeCrunchyrollSeriesUrl,
  queryFromCrunchyrollUrl,
  searchCrunchyroll,
} from "./crunchyroll.js";
import type { AnimeSummary, CrunchyrollMetadata } from "./types.js";
import { cleanText, uniqueStrings } from "./utils.js";

export class AnimeNotFoundError extends Error {}

function looksLikeUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

export async function findAnime(input: string): Promise<AnimeSummary> {
  const trimmedInput = input.trim();
  if (!trimmedInput) throw new AnimeNotFoundError("Please enter an anime title or Crunchyroll series URL.");
  if (trimmedInput.length > 200) throw new AnimeNotFoundError("Please keep the title or URL under 200 characters.");

  let crunchyrollUrl = normalizeCrunchyrollSeriesUrl(trimmedInput);
  if (looksLikeUrl(trimmedInput) && !crunchyrollUrl) {
    throw new AnimeNotFoundError("That link is not a valid Crunchyroll series URL.");
  }

  const initialMetadataQuery = crunchyrollUrl
    ? queryFromCrunchyrollUrl(crunchyrollUrl)
    : trimmedInput;
  let aniList;
  try {
    aniList = await searchAniList(initialMetadataQuery || trimmedInput);
  } catch {
    // Crunchyroll metadata can still be returned if AniList is temporarily unavailable.
  }

  let searchResult;
  if (!crunchyrollUrl) {
    try {
      searchResult = await searchCrunchyroll(trimmedInput, aniList?.alternativeTitles ?? []);
      crunchyrollUrl = searchResult?.url;
    } catch {
      // AniList still provides a useful result if web search is temporarily unavailable.
    }
  }

  let crunchyroll: CrunchyrollMetadata | undefined;
  if (crunchyrollUrl) {
    try {
      crunchyroll = await fetchCrunchyrollMetadata(crunchyrollUrl);
    } catch {
      crunchyroll = { url: crunchyrollUrl, genres: [] };
    }
  }

  if (!aniList && (crunchyroll?.title || searchResult?.title)) {
    try {
      aniList = await searchAniList(crunchyroll?.title ?? searchResult?.title ?? trimmedInput);
    } catch {
      // Continue with the Crunchyroll result.
    }
  }

  const title = crunchyroll?.title ?? aniList?.title ?? searchResult?.title;
  const description = cleanText(crunchyroll?.description ?? aniList?.description);
  if (!title || !description) {
    throw new AnimeNotFoundError(
      "I could not find enough information for that anime. Try its full title or paste its Crunchyroll series link.",
    );
  }

  const sources = uniqueStrings([
    crunchyrollUrl ? "Crunchyroll" : undefined,
    aniList ? "AniList fallback" : undefined,
  ]);
  const heroImage = crunchyroll?.heroImage ?? aniList?.bannerImage ?? aniList?.coverImage;

  return {
    title,
    description,
    genres: crunchyroll?.genres.length ? crunchyroll.genres : (aniList?.genres ?? []),
    ...(crunchyrollUrl ? { crunchyrollUrl } : {}),
    ...(aniList?.aniListUrl ? { aniListUrl: aniList.aniListUrl } : {}),
    ...(crunchyroll?.seriesLogo ? { seriesLogo: crunchyroll.seriesLogo } : {}),
    ...(heroImage ? { heroImage } : {}),
    ...(aniList?.coverImage ? { coverImage: aniList.coverImage } : {}),
    ...(aniList?.episodes ? { episodes: aniList.episodes } : {}),
    ...(aniList?.seasonYear ? { seasonYear: aniList.seasonYear } : {}),
    ...(aniList?.averageScore ? { averageScore: aniList.averageScore } : {}),
    sources,
  };
}
