import type { AniListMetadata } from "./types.js";
import { cleanText, fetchWithTimeout, titleScore, uniqueStrings } from "./utils.js";

const ANILIST_ENDPOINT = "https://graphql.anilist.co";

interface AniListMedia {
  title: {
    romaji?: string | null;
    english?: string | null;
    native?: string | null;
  };
  description?: string | null;
  genres?: string[] | null;
  coverImage?: { extraLarge?: string | null; large?: string | null } | null;
  bannerImage?: string | null;
  siteUrl?: string | null;
  episodes?: number | null;
  seasonYear?: number | null;
  averageScore?: number | null;
}

interface AniListResponse {
  data?: { Page?: { media?: AniListMedia[] | null } | null };
  errors?: Array<{ message: string }>;
}

const query = `
  query AnimeSearch($search: String!) {
    Page(page: 1, perPage: 10) {
      media(search: $search, type: ANIME, sort: SEARCH_MATCH) {
        title { romaji english native }
        description(asHtml: false)
        genres
        coverImage { extraLarge large }
        bannerImage
        siteUrl
        episodes
        seasonYear
        averageScore
      }
    }
  }
`;

export async function searchAniList(search: string): Promise<AniListMetadata | undefined> {
  const response = await fetchWithTimeout(ANILIST_ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      "user-agent": "CrunchyrollAnimeSummaryBot/1.0",
    },
    body: JSON.stringify({ query, variables: { search } }),
  });

  if (!response.ok) {
    throw new Error(`AniList returned HTTP ${response.status}.`);
  }

  const payload = (await response.json()) as AniListResponse;
  if (payload.errors?.length) {
    throw new Error(payload.errors[0]?.message ?? "AniList search failed.");
  }

  const results = payload.data?.Page?.media ?? [];
  const ranked = results
    .map((media) => ({
      media,
      score: Math.max(
        ...uniqueStrings([media.title.english, media.title.romaji, media.title.native]).map((title) =>
          titleScore(search, title),
        ),
      ),
    }))
    .sort((a, b) => b.score - a.score);

  const best = ranked[0]?.media;
  if (!best) return undefined;

  const alternativeTitles = uniqueStrings([best.title.english, best.title.romaji, best.title.native]);
  const title = best.title.english ?? best.title.romaji ?? best.title.native;
  if (!title) return undefined;
  const description = cleanText(best.description);
  const coverImage = best.coverImage?.extraLarge ?? best.coverImage?.large ?? undefined;

  return {
    title,
    alternativeTitles,
    ...(description ? { description } : {}),
    genres: uniqueStrings(best.genres ?? []),
    ...(coverImage ? { coverImage } : {}),
    ...(best.bannerImage ? { bannerImage: best.bannerImage } : {}),
    ...(best.siteUrl ? { aniListUrl: best.siteUrl } : {}),
    ...(best.episodes ? { episodes: best.episodes } : {}),
    ...(best.seasonYear ? { seasonYear: best.seasonYear } : {}),
    ...(best.averageScore ? { averageScore: best.averageScore } : {}),
  };
}
