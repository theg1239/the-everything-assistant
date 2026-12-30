# Discord bot

Express and `discord.js` service that connects a Discord bot to the main application chat API. It is not part of the current Cloudflare release.

See [docs/adr/0016-bots-and-helpers.md](../../docs/adr/0016-bots-and-helpers.md) for authentication, reconnect, and stream parsing decisions.

## Set up

1. Create a bot application in the Discord Developer Portal and enable Server Members Intent and Message Content Intent.
2. Invite the bot with permissions to read messages, read message history, send messages, embed links, and mention everyone.
3. Install dependencies and build:

```bash
cd services/discord
npm ci
npm run build
```

Set `DISCORD_TOKEN`, `BOT_OWNER_ID`, and `DISCORD_BOT_API_SECRET` in `.env` or the process environment.

## Run

```bash
npm run dev
# or
npm run build && npm start
```

Slash commands: `/ask <question>`, `/status`, `/help`.

## API

Every `/api/*` route requires `Authorization: Bearer <DISCORD_BOT_API_SECRET>`. `GET /health` is public.

- `GET /health`
- `GET /api/discord/status`
- `POST /api/discord/send` (`{ channelId, message }`)
- `POST /api/webhook` (`{ type, data }`)
- `POST /api/discord/restart` (disabled when `NODE_ENV=production`)

Example:

```bash
curl http://127.0.0.1:3002/api/discord/status \
  -H "Authorization: Bearer $DISCORD_BOT_API_SECRET"
```

## Settings

| Variable | Default | Purpose |
| --- | --- | --- |
| `DISCORD_TOKEN` | required | Discord bot token |
| `BOT_OWNER_ID` | required | Discord user id with owner privileges |
| `DISCORD_BOT_API_SECRET` | required | Shared bearer secret for `/api/*` |
| `DISCORD_BOT_INSECURE_DEV` | unset | Set to `1` for unauthenticated local dev outside production |
| `MAIN_APP_URL` | `http://localhost:3000` | Base URL of the main application |
| `MAIN_APP_API_KEY` | `default-key` | Bearer key sent to the main application |
| `HOST` | `127.0.0.1` | Bind address |
| `PORT` | `3002` | Listen port |
| `ALLOWED_ORIGINS` | `http://localhost:3000` | Comma-separated CORS origins |
| `RATE_LIMIT_WINDOW_MS` | `900000` | HTTP rate limit window in milliseconds |
| `RATE_LIMIT_MAX_REQUESTS` | `100` | Max HTTP requests per window per IP |
| `NODE_ENV` | unset | Set to `production` to disable dev routes and error details |

## Tests

```bash
npm run typecheck
npm run build
npm test
```
