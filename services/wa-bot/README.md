# WhatsApp bot

Express and `whatsapp-web.js` service that connects a WhatsApp account to the main application chat API. It is not part of the current Cloudflare release.

See [docs/adr/0016-bots-and-helpers.md](../../docs/adr/0016-bots-and-helpers.md) for authentication, stream parsing, contact lookup, and history fetch decisions.

## Set up

Requires Node.js 22 or newer and Chromium or Chrome for Puppeteer.

```bash
cd services/wa-bot
npm ci
```

Set `WA_BOT_API_SECRET` (for example with `openssl rand -hex 32`), `MAIN_APP_URL`, and `MAIN_APP_API_KEY`. Set `WHATSAPP_OWNER_NUMBER` to the owner's digits with country code if you want owner commands enabled.

On first start, scan the QR code printed in the terminal from WhatsApp (Settings, Linked Devices, Link a Device). Session files are stored under `WHATSAPP_SESSION_PATH`.

## Run

```bash
npm run dev
# or
npm start
```

Chat commands: `!ask <question>`, `!context [limit] [question]`, `!no`, `!status`, `!help`, `!linkvtop`, and `!everyone [message]` (owner only in groups).

## API

Every `/api/*` route requires `Authorization: Bearer <WA_BOT_API_SECRET>`. `GET /health` is public.

- `GET /health`
- `GET /api/whatsapp/status`
- `POST /api/whatsapp/send` (`{ phoneNumber, message }`)
- `GET /api/whatsapp/conversations`
- `POST /api/webhook` (`{ type, data }`)
- `POST /api/whatsapp/restart` (disabled when `NODE_ENV=production`)
- `POST /api/whatsapp/test` (disabled when `NODE_ENV=production`)

Example:

```bash
curl http://127.0.0.1:3001/api/whatsapp/status \
  -H "Authorization: Bearer $WA_BOT_API_SECRET"
```

## Settings

| Variable | Default | Purpose |
| --- | --- | --- |
| `WA_BOT_API_SECRET` | required | Shared bearer secret for `/api/*` |
| `WA_BOT_INSECURE_DEV` | unset | Set to `1` for unauthenticated local dev outside production |
| `HOST` | `127.0.0.1` | Bind address |
| `PORT` | `3001` | Listen port |
| `ALLOWED_ORIGINS` | `http://localhost:3000` | Comma-separated CORS origins |
| `RATE_LIMIT_WINDOW_MS` | `900000` | HTTP rate limit window in milliseconds |
| `RATE_LIMIT_MAX_REQUESTS` | `100` | Max HTTP requests per window per IP |
| `MAIN_APP_URL` | `http://localhost:3000` | Base URL of the main application |
| `MAIN_APP_API_KEY` | `default-key` | Bearer key sent to the main application |
| `MAIN_APP_SIGNING_SECRET` / `WA_SIGNING_SECRET` | unset | Optional HMAC secret for signing requests to the main app |
| `WHATSAPP_SESSION_PATH` | `./whatsapp-session` | Directory for LocalAuth session storage |
| `WHATSAPP_CLIENT_ID` | `wa-bot-client` | LocalAuth client identifier |
| `WHATSAPP_OWNER_NUMBER` | empty | Owner account digits with country code |
| `WHATSAPP_PUPPETEER_ARGS` | `--no-sandbox,--disable-setuid-sandbox` | Comma-separated browser flags |
| `WHATSAPP_CHROME_PATH` | auto-detected | Optional Chrome or Chromium binary path |
| `WHATSAPP_PUPPETEER_TIMEOUT_MS` | `60000` | Browser launch timeout in milliseconds |
| `WHATSAPP_WEB_VERSION` | bundled | Optional pinned WhatsApp Web version |
| `WHATSAPP_CONTACT_LOOKUP_CONCURRENCY` | `5` | Parallel contact lookups during history reads |
| `WHATSAPP_CONTEXT_MAX_MESSAGES` | `10` | Stored messages per conversation context |
| `WHATSAPP_CONTEXT_MAX_AGE_MS` | `1800000` | Conversation context expiry in milliseconds |
| `WHATSAPP_CONTEXT_CLEANUP_INTERVAL_MS` | `300000` | Interval for pruning expired contexts |
| `WHATSAPP_RATE_LIMIT_WINDOW_MS` | `900000` | Per-sender chat command rate limit window |
| `WHATSAPP_RATE_LIMIT_MAX_MESSAGES` | `10` | Max chat messages per sender per window |
| `WHATSAPP_DM_THRESHOLD_CHARS` | `300` | Character count above which group replies move to DM |
| `WHATSAPP_MAX_MESSAGE_LENGTH` | `4000` | Max characters per outgoing message chunk |
| `WHATSAPP_MESSAGE_DELAY_MS` | `1000` | Delay between multi-part message chunks |
| `WHATSAPP_RECENT_BOT_MESSAGE_TTL_MS` | `300000` | Retention window for ignoring the bot's own messages |
| `WHATSAPP_HISTORY_DEFAULT_LIMIT` | `150` | Default message count for `!context` |
| `WHATSAPP_HISTORY_QUESTION_LIMIT` | `250` | Default message count for `!context` with a question |
| `WHATSAPP_HISTORY_MIN_LIMIT` | `20` | Minimum allowed `!context` limit |
| `WHATSAPP_HISTORY_MAX_LIMIT` | `800` | Maximum allowed `!context` limit |
| `WHATSAPP_HISTORY_MAX_AGE_DAYS` | `7` | Default day window for `!context` without a limit |

## Tests

```bash
npm test
```
