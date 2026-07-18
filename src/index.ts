import { ActivityType, Client, Events, GatewayIntentBits, MessageFlags } from "discord.js";
import { findAnime, AnimeNotFoundError } from "./anime-service.js";
import { buildAnimeEmbed } from "./command.js";
import { config } from "./config.js";

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const lastRequestByUser = new Map<string, number>();
const COOLDOWN_MS = 8_000;

client.once(Events.ClientReady, (readyClient) => {
  readyClient.user.setPresence({
    activities: [{ name: "anime", type: ActivityType.Watching }],
    status: "dnd",
  });
  console.log(`Ready as ${readyClient.user.tag}.`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand() || interaction.commandName !== "anime") return;

  if (config.allowedUserIds.size && !config.allowedUserIds.has(interaction.user.id)) {
    await interaction.reply({
      content: "This is a personal bot and you are not on its allowed-user list.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const now = Date.now();
  const lastRequest = lastRequestByUser.get(interaction.user.id) ?? 0;
  if (now - lastRequest < COOLDOWN_MS) {
    const seconds = Math.ceil((COOLDOWN_MS - (now - lastRequest)) / 1_000);
    await interaction.reply({
      content: `Please wait ${seconds} second${seconds === 1 ? "" : "s"} before searching again.`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  lastRequestByUser.set(interaction.user.id, now);
  await interaction.deferReply();

  try {
    const query = interaction.options.getString("query", true);
    const anime = await findAnime(query);
    await interaction.editReply({ embeds: [buildAnimeEmbed(anime)] });
  } catch (error) {
    const message =
      error instanceof AnimeNotFoundError
        ? error.message
        : "The anime lookup services did not respond. Please try again in a moment.";
    console.error(error);
    await interaction.editReply({ content: message });
  }
});

await client.login(config.discordToken);
