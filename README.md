# Crunchyroll Anime Summary Discord Bot

A personal Discord bot with one command:

```text
/anime query:love is war
/anime query:https://www.crunchyroll.com/series/GRJ0J828Y/kaguya-sama-love-is-war
```

The bot resolves the Crunchyroll series, then posts a spoiler-free description, genres, a watch link, the series logo as a thumbnail, and hero/background art as the large embed image.


The parser is deliberately defensive. A read-only web proxy may be used when Crunchyroll's anti-bot page blocks its public sitemap, and AniList keeps the summary useful if a series page cannot be read.

## 1. Create the Discord app

1. Open the [Discord Developer Portal](https://discord.com/developers/applications) and create an application.
2. On **Bot**, create the bot and copy its token.
3. On **OAuth2 → URL Generator**, select `bot` and `applications.commands`.
4. Give the bot **Send Messages** and **Embed Links**, open the generated URL, and add it to your server.
5. Enable Discord's Developer Mode, right-click your server, and copy its server ID. This becomes `DISCORD_GUILD_ID` while testing.

The bot uses slash commands, so it does not need the privileged Message Content intent.

## 2. Configure it

Install Node.js 20 or newer, then open a terminal in this folder:

```bash
npm install
```

Copy `config.example.env` to `.env` and fill in:

```dotenv
DISCORD_TOKEN=your_bot_token
DISCORD_CLIENT_ID=your_application_id
DISCORD_GUILD_ID=your_test_server_id
ALLOWED_USER_IDS=your_discord_user_id
```

`ALLOWED_USER_IDS` is optional. Set it to your Discord user ID to make the bot personal. Multiple IDs can be comma-separated.


## 3. Register and run

Register the slash command:

```bash
npm run register
```

Build and start the bot:

```bash
npm run build
npm start
```

Guild registration appears almost immediately. If you remove `DISCORD_GUILD_ID`, `npm run register` registers the command globally, which can take longer to appear.

## Notes

- The bot only accepts arbitrary text or a URL on the Crunchyroll domain; it never fetches user-supplied third-party URLs.
- Requests have timeouts and each user has an eight-second cooldown.
- Availability and metadata vary by region.
- Artwork and descriptions remain the property of their respective rights holders; this bot only links to and displays remotely hosted public metadata.
