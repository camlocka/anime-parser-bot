import { REST, Routes } from "discord.js";
import { animeCommand } from "./command.js";
import { config } from "./config.js";

const rest = new REST({ version: "10" }).setToken(config.discordToken);
const route = config.discordGuildId
  ? Routes.applicationGuildCommands(config.discordClientId, config.discordGuildId)
  : Routes.applicationCommands(config.discordClientId);

await rest.put(route, { body: [animeCommand.toJSON()] });
console.log(
  config.discordGuildId
    ? `Registered /anime in guild ${config.discordGuildId}.`
    : "Registered /anime globally. Global registration can take time to appear.",
);
