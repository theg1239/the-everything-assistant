# 0016 Bots, Codex proxy and papers portal

These folders under `services` are not part of the Cloudflare release.

## Decided

**All of them**

- A service with an API needs a shared secret and does not start without one. The switch that turns this off works only outside production. Secrets are hashed before a constant time compare, so length gives nothing away.
- They listen on loopback unless a host is set.
- The secret is checked before the body is read. The public health address says only that the service is alive. Test addresses do not exist in production.
- Zod treats a bare `z.unknown()` field as required, so fields that may be missing say so.

**Codex proxy** (`services/codex-proxy`)

- The caller names the person it acts for, and only the main app holds the token.
- Each person gets a private folder and an empty workspace. Ids that are not plain are hashed.
- Built in shell, file and web tools are off. Options that would weaken this are removed, and ours are added last so they win. The program sees a short list of environment variables and no secrets.
- Bun holds writes back, so each line is flushed.
- Incoming JSON-RPC lines are validated without silently dropping wrong types. Failures are logged without tokens or message content, unknown message types and auth modes are logged once per type, and turn requests reject unknown `personality` values.

**Discord** (`services/discord`)

- discord.js reconnects by itself after a normal drop. After a close it does not recover from, a new client is made, because a destroyed one cannot sign in again. Events from the old one are ignored. Tries wait longer each time.
- Health reports the real connection.
- Typing notices never delay or fail an answer. Replies to a channel and to a person go out together, and an error message waits for both.
- The Express error handler keeps its four parameters, because Express counts them. Express 5 also gives listen errors to the callback.
- Chat answers are read with a strict SSE parser for the AI SDK UI message stream (or plain text when the response is not `text/event-stream`), without regex scraping or the legacy numbered format.

**WhatsApp** (`services/wa-bot`)

- The library's own web version is used unless `WHATSAPP_WEB_VERSION` is set.
- Operator limits, timeouts and history bounds are read from environment variables in one place with defaults matching the previous hardcoded values.
- Contacts are looked up once per sender, five at a time by default.
- Chat history is fetched with a single `chat.fetchMessages({ limit })` call because `whatsapp-web.js` only accepts `limit` and `fromMe` (no cursor or `before` paging; the library loads earlier pages internally up to `limit`).
- Chat answers use the same strict SSE UI message stream reader as the Discord bot, without regex scraping or the legacy numbered format.

**Papers portal** (`services/papers`)

- It has its own lockfile, so its root is set by hand. Secrets are read at run time and never go in the config's `env`, which would put them in the build.
- Its server actions check their input, since anyone can call them.
- Theme variables are declared inline so dark mode can change them. Buttons get their pointer back, which Tailwind 4 removed.
