# VTOP proxy

The app sends commands to this Node service. It runs our [build of cli-top](session/README.md) and returns JSON, choices and signed downloads. See [ADR 0014](../../docs/adr/0014-vtop-proxy.md) for the design.

## Run

Use Node 22 or later in `services/proxy-service`. This starts the local fake on port 3001. Use dummy credentials.

```sh
npm ci
MCP_ENABLED=false PROXY_AUTH_DISABLED=true CLI_TOP_LATEST_JSON_CACHE=false \
  BINARY_PATH="$PWD/test/fixtures/session.js" npm start
```

## Test

```sh
npm run check
npm test
```

The tests run a fake client and a loopback server. For the container image, run `bash scripts/smoke-container.sh` with Docker running.

## HTTP API

Send JSON with `Content-Type: application/json`. Protected requests take `Authorization: Bearer <proxy key>` or `X-Proxy-Key`. The local example above disables that check.

**Start a task** with `POST /vtop`.

```json
{"username":"student","password":"demo","command":"course-page","listing":true}
```

A completed task has `status: "completed"`, `structured_data` and display text in `data`. Use `flags` for command arguments. For example, `{"semester":"list"}` requests semester options. Set `fresh: true` to bypass cached reads.

Use `listing: true` to stop at every choice, even a single option. A listing cannot download or submit. A student's VTOP login is kept for 14 minutes after the last read and shared by every call for them. To read leave or night slip fields, send `form: true` and a random `sessionId` of 16 to 64 letters, digits, underscores or hyphens.

**Answer a step** with `POST /vtop/continue`. Send the latest continuation and the same password.

```json
{"continuation":"<token from response>","password":"demo","choice":"2"}
```

| Status | Choice |
| --- | --- |
| `needs_selection` | An id from `step.options`. Multiple selections also take an array, a range like `"1,3-5"` or `"all"`. |
| `needs_input` | A value in `step.format` or an option id when listed. |
| `needs_confirmation` | Boolean `true` to submit after review or `false` to cancel. |

**Read several commands** with `POST /sync` (also `/vtop-sync`). Each item in `results` has a command, success flag and result or error.

```json
{"username":"student","password":"demo","commands":["attendance","marks"]}
```

Add `?stream=1` to `/vtop` or `/sync` for newline-delimited JSON. Tasks send progress messages then a result. Sync sends entries then a final status. On failure check `errorKind` and `retryable`.

| Other requests | Example |
| --- | --- |
| Public health check. On Cloudflare this checks the Worker only. | `curl "$BASE/health"` |
| Protected counters | `curl -H "X-Proxy-Key: $PROXY_API_KEY" "$BASE/stats"` |
| Signed file or zip from `files[].url` or `bundle.url` | `curl -o download "$SIGNED_URL"` |
| Standalone command and flag list | `curl "$BASE/commands"` |

Standalone MCP clients connect to `/mcp`. With OAuth, call a command by name, for example `marks` with `{}`. Use `vtop-continue` for choices and `sync` for batches. Cloudflare disables MCP.

## Security

Use HTTPS in production. Keep the proxy key on the server. Treat passwords, tokens and signed links as secrets. Use the fake only for development.

## Deploy

Use Workers Paid with Containers enabled, Docker and an authenticated Cloudflare CLI. Set `PROXY_PUBLIC_URL` and `ALLOWED_ORIGINS` in [cloudflare.config.ts](cloudflare/cloudflare.config.ts) to the proxy and app HTTPS origins without trailing slashes.

Export `PROXY_PUBLIC_URL` and `PROXY_API_KEY` for the smoke test. Set `SECRETS_FILE` to the absolute path of a private JSON file outside the checkout. Give `PROXY_API_KEY` and `PROXY_TOKEN_SECRET` separate stable random values of at least 32 bytes each, encoded as hex.

```sh
cd cloudflare
npm ci
npx cf deploy --dry-run --secrets-file "$SECRETS_FILE"
npx cf deploy --secrets-file "$SECRETS_FILE"
PROXY_BASE_URL="$PROXY_PUBLIC_URL" node smoke.mjs
```

Deploy the proxy first. Then release the app with `VTOP_PROXY_URL` and `VTOP_PROXY_API_KEY` set to the same origin and key.

## Configuration

| Variable | Purpose or default |
| --- | --- |
| `PORT`, `BINARY_PATH` | `3001`, bundled Linux amd64 `binary` |
| `PROXY_API_KEY`, `PROXY_TOKEN_SECRET` | Caller key and token secret. Without a stable secret, tokens expire on restart. |
| `PROXY_AUTH_DISABLED` | Local testing only. Ignored in production. |
| `PROXY_PUBLIC_URL`, `ALLOWED_ORIGINS` | Signed link origin and comma-separated browser origins |
| `WORKFLOW_TOKEN_TTL_SECONDS`, `FILE_TTL_SECONDS` | 900, 3600 |
| `CLI_TIMEOUT`, `CLI_DOWNLOAD_TIMEOUT` | 120000, 300000 ms |
| `CLI_MAX_CONCURRENCY`, `CLI_PER_USER_CONCURRENCY` | Twice the CPU count with a minimum of four, one per user |
| `RESULT_CACHE_ENABLED`, `CLI_TOP_LATEST_JSON_CACHE` | Both on by default |
| `MCP_ENABLED`, `MCP_OAUTH_ENABLED` | Standalone MCP and OAuth switches |
| `MCP_OAUTH_CONSENT_SECRET` | Required for OAuth, at least 16 characters |
| `MCP_OAUTH_ISSUER_URL`, `MCP_OAUTH_RESOURCE_SERVER_URL` | Public OAuth and MCP URLs. Defaults use localhost. |
| `MCP_OAUTH_STATIC_CLIENTS`, `MCP_OAUTH_REDIRECT_ALLOWLIST` | JSON array of clients and allowed redirect hosts |

See [config.js](src/config.js) for queue, rate and storage limits.
