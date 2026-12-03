# Mad-Eye Moody Lens Discord bot (Sprint 3, G4)

A thin client of the Moody Lens API (`/api/v1`). No model runs here: every check uses the same
server, models, bands and privacy rules as the web app. It reuses the Telegram bot's API client
(`telegram-bot/mml_bot`), so both bots talk to the API identically.

## What it does

- **`/check file:<attachment>`**: checks an image, audio clip or video. The answer is private
  (visible only to you) by default. Explicitly choose `private:false` to post a result publicly.
- **Right-click a message → Apps → "Check with Moody Lens"**: checks that message's first attachment
  and always replies privately.
- Each answer is an embed. The verdict is shown with colour, shape and text. Buttons:
  - **Explain**: the "why this verdict" summary, shown only to you;
  - **Full report**: the web app's result page, where the PDF/JSON report is made in the browser. Needs `BOT_WEB_APP_URL`.

## Set up

1. Create an application at <https://discord.com/developers/applications>, add a **Bot**, and copy its token.
2. Invite it with the `applications.commands` and `bot` scopes. No privileged intents are needed: slash commands and message menus don't read message content.
3. Configure: `cp .env.example .env`, then set `DISCORD_BOT_TOKEN` and `MML_API_BASE_URL`.
4. Run it locally from the repository root:
   `PYTHONPATH=discord-bot:telegram-bot python -m mml_discord.bot`

   Or with Docker: `docker compose -f functional-ui-models-backend/docker-compose.prod.yml --profile discord up -d`.

Global slash commands can take up to an hour to appear. While developing, set
`DISCORD_DEV_GUILD_ID` to your test server's id to sync them there instantly.

## Privacy

Attachments are read into memory, sent to the API under a generic name, and dropped. The bot
stores nothing and logs no content, file names, user, channel or server ids. A message author's
display name appears only in the private context-menu reply. Slash-command results are public
only when the user explicitly selects `private:false`. Buttons work while the bot runs; a restart disables
old ones, but results stay viewable in the web app for 7 days.

## Tests

```bash
pip install -r requirements.txt pytest
python -m pytest        # no Discord connection (fake interactions)
```
