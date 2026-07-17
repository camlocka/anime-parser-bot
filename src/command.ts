import { EmbedBuilder, SlashCommandBuilder } from "discord.js";
import type { AnimeSummary } from "./types.js";
import { truncate } from "./utils.js";

export const animeCommand = new SlashCommandBuilder()
  .setName("anime")
  .setDescription("Find and summarize an anime available on Crunchyroll")
  .addStringOption((option) =>
    option
      .setName("query")
      .setDescription("Anime name or Crunchyroll series link")
      .setRequired(true)
      .setMaxLength(200),
  );

export function buildAnimeEmbed(anime: AnimeSummary): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setColor(0xf47521)
    .setTitle(truncate(anime.title, 256))
    .setDescription(truncate(anime.description, 4_000))
    .setFooter({ text: `Sources: ${anime.sources.join(" + ") || "public anime metadata"}` });

  if (anime.crunchyrollUrl) embed.setURL(anime.crunchyrollUrl);

  const thumbnail = anime.seriesLogo ?? anime.coverImage;
  if (thumbnail) embed.setThumbnail(thumbnail);
  if (anime.heroImage) embed.setImage(anime.heroImage);

  if (anime.genres.length) {
    embed.addFields({ name: "Genres", value: truncate(anime.genres.join(" • "), 1_024) });
  }

  const facts = [
    anime.seasonYear ? `Year: **${anime.seasonYear}**` : undefined,
    anime.episodes ? `Episodes: **${anime.episodes}**` : undefined,
    anime.averageScore ? `AniList score: **${anime.averageScore}%**` : undefined,
  ].filter((value): value is string => Boolean(value));
  if (facts.length) embed.addFields({ name: "Details", value: facts.join("  •  ") });

  if (anime.crunchyrollUrl) {
    embed.addFields({ name: "Watch", value: `[Open on Crunchyroll](${anime.crunchyrollUrl})` });
  }

  return embed;
}
