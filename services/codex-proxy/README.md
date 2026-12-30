# Codex proxy

Bun HTTP service that runs `codex app-server` per user and exposes turn and login endpoints over HTTP. It is not part of the current Cloudflare release.

See [docs/adr/0016-bots-and-helpers.md](../../docs/adr/0016-bots-and-helpers.md) for isolation, authentication, and runtime decisions.

## Set up

Install Bun, Node.js, and the `codex` binary, then install dependencies:

```bash
cd services/codex-proxy
npm ci
```

Set `CODEX_PROXY_AUTH_TOKEN` (for example with `openssl rand -hex 32`). For local development only, you may set `CODEX_PROXY_INSECURE_DEV=1` when `NODE_ENV` is not `production`.

## Run

```bash
bun run dev
# or
bun run start
```

## API

Every `/v1/*` route requires `Authorization: Bearer <CODEX_PROXY_AUTH_TOKEN>` or `x-codex-proxy-token: <CODEX_PROXY_AUTH_TOKEN>`. `GET /health` is public.

- `GET /health`
- `POST /v1/chatgpt/status` (`{ userId }`)
- `POST /v1/chatgpt/start` (`{ userId }`)
- `POST /v1/chatgpt/cancel` (`{ userId, loginId? }`)
- `POST /v1/chatgpt/disconnect` (`{ userId }`)
- `POST /v1/chatgpt/dispose` (`{ userId }`)
- `POST /v1/chatgpt/turn/start` (`{ userId, options }`)
- `POST /v1/chatgpt/turn/next` (`{ userId, runId, timeoutMs? }`)
- `POST /v1/chatgpt/turn/tool-result` (`{ userId, runId, requestId, result }`)
- `POST /v1/chatgpt/turn/close` (`{ userId, runId }`)
- `POST /v1/chatgpt/turn` (`{ userId, options }`)

Example:

```bash
curl -X POST http://127.0.0.1:8788/v1/chatgpt/status \
  -H "Authorization: Bearer $CODEX_PROXY_AUTH_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"userId":"user-1"}'
```

## Settings

| Variable | Default | Purpose |
| --- | --- | --- |
| `CODEX_PROXY_AUTH_TOKEN` | required | Shared bearer secret for `/v1/*` |
| `CODEX_PROXY_INSECURE_DEV` | unset | Set to `1` for unauthenticated local dev outside production |
| `CODEX_PROXY_HOST` / `HOST` | `127.0.0.1` | Bind address |
| `CODEX_PROXY_PORT` | `8788` | Listen port |
| `CODEX_BIN` | `codex` | Path or name of the Codex binary |
| `CODEX_FLAGS` / `CODEX_FLAGS_JSON` | empty | Extra CLI flags passed before `app-server` |
| `CODEX_APP_SERVER_FLAGS` / `CODEX_APP_SERVER_FLAGS_JSON` | empty | Extra CLI flags passed after `app-server` |
| `CODEX_APP_SERVER_HOME_ROOT` | `~/.the-everything-assistant/codex-proxy-home` | Root directory for per-user homes |
| `CODEX_APP_SERVER_MODEL` | unset | Default model when the request omits `options.model` |
| `CODEX_APP_SERVER_STARTUP_TIMEOUT_MS` | `15000` | Startup timeout for `initialize` |
| `CODEX_APP_SERVER_REQUEST_TIMEOUT_MS` | `45000` | Timeout per JSON-RPC request |
| `CODEX_APP_SERVER_TURN_TIMEOUT_MS` | `180000` | Upper bound for turn and tool waits |
| `CODEX_PROXY_CHATGPT_LOGIN_MODE` | `device` | Login flow: `device` or `browser` |
| `CODEX_OPENAI_ISSUER` | `https://auth.openai.com` | OpenAI auth base URL |
| `CODEX_CHATGPT_CLIENT_ID` | built-in client id | OAuth client id for device flow |
| `CODEX_PROXY_OPENAI_REQUEST_TIMEOUT_MS` | `20000` | Timeout for OpenAI auth HTTP calls |
| `CODEX_PROXY_DEVICE_AUTH_TIMEOUT_MS` | `900000` | Maximum wait for device login completion |
| `CODEX_PROXY_EXTERNAL_REFRESH_LEEWAY_MS` | `60000` | Refresh window before token expiry |
| `CODEX_PROXY_SESSION_IDLE_MS` | `1800000` | Idle session expiry |
| `CODEX_PROXY_SESSION_SWEEP_MS` | `300000` | Cleanup sweep interval |
| `CODEX_PROXY_RUN_RETENTION_MS` | `600000` | Retention time for completed turn runs |

## Tests

No unit test suite is defined yet. Run the typecheck:

```bash
npm run typecheck
```
