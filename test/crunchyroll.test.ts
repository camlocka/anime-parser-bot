import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeCrunchyrollSeriesUrl,
  parseCrunchyrollHtml,
  parseSeriesUrlsFromSitemap,
  queryFromCrunchyrollUrl,
} from "../src/crunchyroll.js";

const seriesUrl = "https://www.crunchyroll.com/series/GRJ0J828Y/kaguya-sama-love-is-war";

test("normalizes localized Crunchyroll series URLs", () => {
  assert.equal(
    normalizeCrunchyrollSeriesUrl(
      "https://www.crunchyroll.com/en-us/series/GRJ0J828Y/kaguya-sama-love-is-war?utm_source=test",
    ),
    seriesUrl,
  );
  assert.equal(normalizeCrunchyrollSeriesUrl("https://example.com/series/GRJ0J828Y/nope"), undefined);
});

test("derives a searchable title from a series slug", () => {
  assert.equal(queryFromCrunchyrollUrl(seriesUrl), "kaguya sama love is war");
});

test("extracts and de-duplicates series links from sitemap XML or reader markdown", () => {
  const body = `
    <loc>${seriesUrl}</loc>
    [Kaguya](${seriesUrl})
    <loc>https://www.crunchyroll.com/series/GOTHER123/another-show</loc>
  `;
  assert.deepEqual(parseSeriesUrlsFromSitemap(body), [
    seriesUrl,
    "https://www.crunchyroll.com/series/GOTHER123/another-show",
  ]);
});

test("extracts description, genres, series logo, and hero art", () => {
  const html = `
    <html>
      <head>
        <meta property="og:title" content="Watch Kaguya-sama: Love Is War - Crunchyroll">
        <meta property="og:description" content="Two proud student leaders try to make the other confess first.">
        <meta property="og:image" content="https://img.example/fallback.jpg">
      </head>
      <body>
        <div class="series-logo"><img src="/logo-small.png" srcset="/logo-small.png 320w, /logo-large.png 900w"></div>
        <section class="hero-logo hero-background" style="background-image: url('https://img.example/hero.jpg')"></section>
        <div class="genres"><a>Comedy</a><a>Romance</a><a>Seinen</a></div>
      </body>
    </html>
  `;

  assert.deepEqual(parseCrunchyrollHtml(html, seriesUrl), {
    url: seriesUrl,
    title: "Kaguya-sama: Love Is War",
    description: "Two proud student leaders try to make the other confess first.",
    genres: ["Comedy", "Romance", "Seinen"],
    seriesLogo: "https://www.crunchyroll.com/logo-large.png",
    heroImage: "https://img.example/hero.jpg",
  });
});

test("uses embedded JSON metadata when visible elements are absent", () => {
  const html = `
    <script type="application/ld+json">
      {
        "name": "Example Anime",
        "description": "An example synopsis.",
        "genres": "Action, Fantasy",
        "seriesLogo": "https://img.example/logo.png",
        "bannerImage": "https://img.example/banner.jpg"
      }
    </script>
  `;

  const parsed = parseCrunchyrollHtml(html, "https://www.crunchyroll.com/series/EXAMPLE/example-anime");
  assert.equal(parsed.title, "Example Anime");
  assert.equal(parsed.description, "An example synopsis.");
  assert.deepEqual(parsed.genres, ["Action", "Fantasy"]);
  assert.equal(parsed.seriesLogo, "https://img.example/logo.png");
  assert.equal(parsed.heroImage, "https://img.example/banner.jpg");
});
