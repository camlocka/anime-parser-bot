import * as cheerio from "cheerio";
import type { CheerioAPI } from "cheerio";
import type { CrunchyrollMetadata, CrunchyrollSearchResult } from "./types.js";
import { cleanText, fetchWithTimeout, titleScore, uniqueStrings } from "./utils.js";

const CRUNCHYROLL_HOSTS = new Set(["crunchyroll.com", "www.crunchyroll.com"]);
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36";

function decodeSearchHref(href: string): string {
  try {
    const parsed = new URL(href, "https://search.brave.com");
    const target = parsed.searchParams.get("url") ?? parsed.searchParams.get("uddg");
    return target ? decodeURIComponent(target) : href;
  } catch {
    return href;
  }
}

export function normalizeCrunchyrollSeriesUrl(input: string): string | undefined {
  try {
    const url = new URL(input);
    if (!CRUNCHYROLL_HOSTS.has(url.hostname.toLowerCase())) return undefined;

    const segments = url.pathname.split("/").filter(Boolean);
    const seriesIndex = segments.findIndex((part) => part.toLowerCase() === "series");
    if (seriesIndex < 0 || !segments[seriesIndex + 1]) return undefined;

    const seriesSegments = segments.slice(seriesIndex, seriesIndex + 3);
    return `https://www.crunchyroll.com/${seriesSegments.map(encodeURIComponent).join("/")}`;
  } catch {
    return undefined;
  }
}

export function queryFromCrunchyrollUrl(url: string): string {
  try {
    const segments = new URL(url).pathname.split("/").filter(Boolean);
    const seriesIndex = segments.findIndex((part) => part.toLowerCase() === "series");
    const slug = segments[seriesIndex + 2];
    return slug ? decodeURIComponent(slug).replace(/[-_]+/g, " ") : "";
  } catch {
    return "";
  }
}

function titleFromCrunchyrollUrl(url: string): string | undefined {
  const query = queryFromCrunchyrollUrl(url);
  return query || undefined;
}

export function parseSeriesUrlsFromSitemap(body: string): string[] {
  return uniqueStrings(
    [...body.matchAll(/https:\/\/www\.crunchyroll\.com\/series\/[A-Z0-9]+\/[a-z0-9][a-z0-9_-]*/gi)].map(
      (match) => normalizeCrunchyrollSeriesUrl(match[0]),
    ),
  );
}

async function sitemapCandidates(titles: string[]): Promise<CrunchyrollSearchResult[]> {
  const letters = uniqueStrings(
    titles.map((title) => normalizeForSitemap(title).match(/[a-z0-9]/i)?.[0]?.toUpperCase() ?? "#"),
  ).slice(0, 4);

  const groups = await Promise.all(
    letters.map(async (letter) => {
      const sitemapUrl = `https://www.crunchyroll.com/sitemaps/series/${encodeURIComponent(letter)}.xml`;
      const urls = [sitemapUrl, `https://r.jina.ai/${sitemapUrl}`];

      for (const url of urls) {
        try {
          const response = await fetchWithTimeout(url, {
            headers: { "user-agent": USER_AGENT, accept: "application/xml,text/plain,text/html" },
          });
          if (!response.ok) continue;
          const candidates = parseSeriesUrlsFromSitemap(await response.text());
          if (candidates.length) {
            return candidates.map((candidateUrl) => {
              const candidateTitle = titleFromCrunchyrollUrl(candidateUrl);
              return {
                url: candidateUrl,
                ...(candidateTitle ? { title: candidateTitle } : {}),
              };
            });
          }
        } catch {
          // Try the reader fallback or the next title initial.
        }
      }
      return [];
    }),
  );

  return groups.flat();
}

function normalizeForSitemap(title: string): string {
  return title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim();
}

async function braveSearchCandidates(title: string): Promise<CrunchyrollSearchResult[]> {
  const searchUrl = new URL("https://search.brave.com/search");
  searchUrl.searchParams.set("q", `site:crunchyroll.com/series ${title}`);
  searchUrl.searchParams.set("source", "web");

  const response = await fetchWithTimeout(searchUrl, {
    headers: { "user-agent": USER_AGENT, accept: "text/html" },
  });
  if (!response.ok) return [];

  const $ = cheerio.load(await response.text());
  const candidates = new Map<string, CrunchyrollSearchResult>();

  $("a[href]").each((_index, element) => {
    const href = decodeSearchHref($(element).attr("href") ?? "");
    const normalizedUrl = normalizeCrunchyrollSeriesUrl(href);
    if (!normalizedUrl || candidates.has(normalizedUrl)) return;

    const rawTitle = cleanText($(element).text());
    const cleanedTitle = rawTitle
      ?.replace(/^watch\s+/i, "")
      .replace(/\s*[-|]\s*crunchyroll\s*$/i, "")
      .trim();

    candidates.set(normalizedUrl, {
      url: normalizedUrl,
      ...(cleanedTitle ? { title: cleanedTitle } : {}),
    });
  });

  return [...candidates.values()];
}

export async function searchCrunchyroll(
  title: string,
  alternativeTitles: string[] = [],
): Promise<CrunchyrollSearchResult | undefined> {
  const searchTitles = uniqueStrings([title, ...alternativeTitles]);
  let candidates = await sitemapCandidates(searchTitles);

  if (!candidates.length) {
    try {
      candidates = await braveSearchCandidates(title);
    } catch {
      return undefined;
    }
  }

  const ranked = candidates
    .map((candidate, index) => ({
      candidate,
      score:
        Math.max(
          ...searchTitles.map((searchTitle) =>
            titleScore(searchTitle, candidate.title ?? queryFromCrunchyrollUrl(candidate.url)),
          ),
        ) -
        index * 0.0001,
    }))
    .sort((a, b) => b.score - a.score);

  return (ranked[0]?.score ?? 0) >= 20 ? ranked[0]?.candidate : undefined;
}

function bestFromSrcset(srcset: string | undefined): string | undefined {
  if (!srcset) return undefined;
  const entries = srcset
    .split(",")
    .map((entry) => entry.trim().split(/\s+/))
    .map(([url, descriptor]) => ({
      url,
      size: Number.parseFloat(descriptor ?? "0") || 0,
    }))
    .filter((entry): entry is { url: string; size: number } => Boolean(entry.url));

  return entries.sort((a, b) => b.size - a.size)[0]?.url;
}

function absoluteHttpUrl(value: string | undefined, baseUrl: string): string | undefined {
  if (!value || value.startsWith("data:")) return undefined;
  try {
    const url = new URL(value, baseUrl);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

function backgroundUrl(style: string | undefined): string | undefined {
  if (!style) return undefined;
  return /background(?:-image)?\s*:\s*url\(["']?([^"')]+)["']?\)/i.exec(style)?.[1];
}

function imageFromContainer(
  $: CheerioAPI,
  container: ReturnType<CheerioAPI>,
  baseUrl: string,
): string | undefined {
  const image = container.is("img") ? container : container.find("img").first();
  const candidate =
    bestFromSrcset(image.attr("srcset")) ??
    image.attr("src") ??
    image.attr("data-src") ??
    backgroundUrl(container.attr("style")) ??
    backgroundUrl(container.find("[style*='background']").first().attr("style"));
  return absoluteHttpUrl(candidate, baseUrl);
}

function collectJsonValues(value: unknown, output: Map<string, string[]>): void {
  if (Array.isArray(value)) {
    value.forEach((item) => collectJsonValues(item, output));
    return;
  }
  if (!value || typeof value !== "object") return;

  for (const [key, item] of Object.entries(value)) {
    const normalizedKey = key.toLowerCase().replace(/[^a-z]/g, "");
    if (typeof item === "string") {
      const list = output.get(normalizedKey) ?? [];
      list.push(item);
      output.set(normalizedKey, list);
    } else if (Array.isArray(item) && item.every((entry) => typeof entry === "string")) {
      const list = output.get(normalizedKey) ?? [];
      list.push(...item);
      output.set(normalizedKey, list);
    } else {
      collectJsonValues(item, output);
    }
  }
}

function firstJsonValue(values: Map<string, string[]>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = values.get(key)?.find(Boolean);
    if (value) return value;
  }
  return undefined;
}

export function parseCrunchyrollHtml(html: string, url: string): CrunchyrollMetadata {
  const $ = cheerio.load(html);
  const jsonValues = new Map<string, string[]>();

  $("script[type='application/ld+json'], script#__NEXT_DATA__, script[type='application/json']").each(
    (_index, script) => {
      try {
        collectJsonValues(JSON.parse($(script).text()) as unknown, jsonValues);
      } catch {
        // Some script tags are not JSON despite their declared content type.
      }
    },
  );

  const title = (
    cleanText($("meta[property='og:title']").attr("content")) ??
    cleanText($("h1").first().text()) ??
    cleanText(firstJsonValue(jsonValues, ["title", "name"]))
  )
    ?.replace(/^watch\s+/i, "")
    .replace(/\s*[-|]\s*crunchyroll\s*$/i, "");

  const description = cleanText(
    $("meta[property='og:description']").attr("content") ??
      $("meta[name='description']").attr("content") ??
      firstJsonValue(jsonValues, ["description", "synopsis"]),
  );

  const visibleGenres = uniqueStrings(
    $("[data-t*='genre'], [class*='genre'] a, [class*='genre'] li")
      .map((_index, element) => cleanText($(element).text()))
      .get(),
  ).filter((genre) => genre.length <= 40);

  const jsonGenres = uniqueStrings([
    ...(jsonValues.get("genre") ?? []),
    ...(jsonValues.get("genres") ?? []).flatMap((value) => value.split(",")),
  ]).filter((genre) => genre.length <= 40);

  const logoContainer = $(
    ".series-logo, [class*='series-logo'], [data-t*='series-logo'], .hero-logo, [class*='hero-logo'], [data-t*='hero-logo']",
  ).first();
  const heroContainer = $(
    ".hero-background, [class*='hero-background'], [data-t*='hero-background'], [class*='hero-image'], [data-t*='hero-image'], section[class*='hero']",
  ).first();

  const jsonLogo = firstJsonValue(jsonValues, ["serieslogo", "herologo", "logo", "logourl"]);
  const jsonHero = firstJsonValue(jsonValues, [
    "heroimage",
    "herourl",
    "backgroundimage",
    "background",
    "bannerimage",
    "banner",
  ]);

  const seriesLogo =
    imageFromContainer($, logoContainer, url) ?? absoluteHttpUrl(jsonLogo, url);
  const heroImage =
    imageFromContainer($, heroContainer, url) ??
    absoluteHttpUrl(jsonHero, url) ??
    absoluteHttpUrl($("meta[property='og:image']").attr("content"), url);

  return {
    url,
    ...(title ? { title } : {}),
    ...(description ? { description } : {}),
    genres: uniqueStrings([...visibleGenres, ...jsonGenres]),
    ...(seriesLogo ? { seriesLogo } : {}),
    ...(heroImage ? { heroImage } : {}),
  };
}

export async function fetchCrunchyrollMetadata(url: string): Promise<CrunchyrollMetadata> {
  const response = await fetchWithTimeout(url, {
    headers: {
      "user-agent": USER_AGENT,
      accept: "text/html,application/xhtml+xml",
      "accept-language": "en-US,en;q=0.8",
    },
  });

  if (!response.ok) {
    return { url, genres: [] };
  }

  return parseCrunchyrollHtml(await response.text(), url);
}
