# Discord bot: a small API client; no models, no GPU, no disk writes.
# Build from the REPOSITORY ROOT (it reuses the Telegram bot's API client):
#   docker build -f discord-bot/Dockerfile .
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /bot
COPY discord-bot/requirements.txt .
RUN pip install -r requirements.txt
# Only the Telegram bot's pure modules are used (client, limits, format, groups); python-telegram-bot
# itself is not installed, and mml_bot.bot is never imported.
COPY telegram-bot/mml_bot ./mml_bot
COPY discord-bot/mml_discord ./mml_discord

RUN useradd --create-home --uid 10003 bot
USER bot
CMD ["python", "-m", "mml_discord.bot"]
