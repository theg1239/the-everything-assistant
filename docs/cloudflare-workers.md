# Cloudflare Workers

The root app uses [vinext](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/) and the Cloudflare Vite plugin. The plugin builds the App Router for workerd. The plain Next build remains available for Node.

## Local preview

1. Use current Node LTS and run `pnpm install --frozen-lockfile`.
2. Put local credentials in the ignored `.dev.vars` file. Use the required names in [cloudflare.config.ts](../cloudflare.config.ts). Export `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE`, `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_VECTOR_HYPERDRIVE`, and `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_PAPERS_HYPERDRIVE` in the shell. Each must contain a complete local PostgreSQL URL with a username and password. [Local Hyperdrive overrides](https://developers.cloudflare.com/hyperdrive/configuration/local-development/) connect directly to those databases. Set `NEXTAUTH_URL` to the preview origin. Set public build inputs in the shell.
3. Run `pnpm preview`. This generates both Prisma clients, builds with `cf build`, restores Next's route types with `next typegen`, and serves the built Worker through `vite preview`. The two builders otherwise overwrite the same route declarations with incompatible types.
4. In another terminal, run `node scripts/check-worker.mjs 4173` with the reported port. The check sends anonymous reads, including two successive queries against the knowledge database. It expects the app tables and `vit_rag_chunks` to exist.
5. Run `pnpm exec cf workers check --mode preview --prebuilt --outfile node_modules/worker-startup.cpuprofile` to measure the built Worker.

## Runtime configuration

[Cloudflare project configuration](https://developers.cloudflare.com/cf/projects/cloudflare-config/) declares required secrets by name. The optional lists in the same file cover integration credentials and settings. Supply a comma-separated list of enabled names in `WORKER_OPTIONAL_BINDINGS` at build time. Exporting a nonempty environment variable with a listed name also selects it. Set the actual values separately as Worker secrets, or in `.dev.vars` for preview. This keeps runtime settings out of the bundle. Rebuild after changing the list.

Use `NEXT_PUBLIC_BASE_URL`, `NEXT_PUBLIC_POSTHOG_HOST`, and `NEXT_PUBLIC_POSTHOG_KEY` at build time. Keep the uppercase prefix. Preserve the existing authentication secret and VTOP key material across releases.

- `ASSETS` serves public files, including datasets used by server tools.
- `UPLOADS` stores public chat files in the existing `the-everything-assistant` R2 bucket. The Worker returns URLs under `cdn.everything-assistant.com` by default. Only Node development uses S3 credentials.
- `NEXT_INC_CACHE_R2_BUCKET` reserves `the-everything-assistant-next-cache` for future shared caching. Leave it out of `WORKER_OPTIONAL_BINDINGS` until a cache adapter needs it. The base port uses no shared route cache.
- Codex on Workers requires `CODEX_PROXY_URL` and `CODEX_PROXY_AUTH_TOKEN`. Local binary settings apply only on Node.
- Redis calls have a 2.5 second deadline and no automatic retries. Keep the store available for quotas, MFA, feedback and WhatsApp OAuth state. The embedding, mess menu and Codex status caches can fall back to their upstream sources.

## Hyperdrive setup

Cloudflare [supports CockroachDB through the PostgreSQL protocol](https://developers.cloudflare.com/hyperdrive/reference/supported-databases-and-features/). Use separate pools for Prisma, vector queries, and the papers archive. Production mode rejects missing, malformed or zero IDs. Preview mode uses zero placeholders for local development.

After authorization, provide each origin's host, port, database, user and password through the shell. Use the app database behind `DATABASE_URL` and the vector database behind `DATABASE_URL2`. For the papers origin, use a role with SELECT access to the papers table. Node reads this archive through `PAPERS_DATABASE_URL`. Keep command tracing disabled. The following commands create remote resources and expose expanded flags to local process inspection.

```sh
cf hyperdrive create --name tea-app --origin-scheme postgres --origin-host "$APP_DB_HOST" --origin-port "$APP_DB_PORT" --origin-database "$APP_DB_NAME" --origin-user "$APP_DB_USER" --origin-password "$APP_DB_PASSWORD"
cf hyperdrive create --name tea-vector --origin-scheme postgres --origin-host "$VECTOR_DB_HOST" --origin-port "$VECTOR_DB_PORT" --origin-database "$VECTOR_DB_NAME" --origin-user "$VECTOR_DB_USER" --origin-password "$VECTOR_DB_PASSWORD"
cf hyperdrive create --name tea-papers --origin-scheme postgres --origin-host "$PAPERS_DB_HOST" --origin-port "$PAPERS_DB_PORT" --origin-database "$PAPERS_DB_NAME" --origin-user "$PAPERS_DB_USER" --origin-password "$PAPERS_DB_PASSWORD"
```

Export the returned IDs as `HYPERDRIVE_ID`, `VECTOR_HYPERDRIVE_ID`, and `PAPERS_HYPERDRIVE_ID`, respectively. [Disable query caching](https://developers.cloudflare.com/hyperdrive/concepts/query-caching/) before routing traffic. Verify all three configurations return `caching.disabled` set to `true`. These are build inputs, separate from Worker secrets.

```sh
cf hyperdrive edit "$HYPERDRIVE_ID" --caching-disabled
cf hyperdrive edit "$VECTOR_HYPERDRIVE_ID" --caching-disabled
cf hyperdrive edit "$PAPERS_HYPERDRIVE_ID" --caching-disabled
cf hyperdrive get "$HYPERDRIVE_ID"
cf hyperdrive get "$VECTOR_HYPERDRIVE_ID"
cf hyperdrive get "$PAPERS_HYPERDRIVE_ID"
```

The Worker reads connection strings from `HYPERDRIVE`, `VECTOR_HYPERDRIVE`, and `PAPERS_HYPERDRIVE`. One request owns each client. The entrypoint waits for the HTTP stream and vinext background tasks before releasing the clients. Static assets bypass this handler. Dynamic responses disable browser and CDN caching.

## Release

The Worker requests a 30-second CPU budget on Workers Paid. Check [platform limits](https://developers.cloudflare.com/workers/platform/limits/) before changing it. Configure bot protection for authentication, MFA and guest chat before opening public traffic. No Vercel BotID check runs on this Worker.

Use `pnpm deploy:worker` only for an authorized production release. It rebuilds and deploys the resulting artifact with resource provisioning disabled. Keep the plain `deploy` script absent while the legacy Pages integration calls it on branch pushes. Builds do not run database migrations or sync the corpus. See [manual corpus sync](05-operations-and-data.md#manual-corpus-sync).

## Public lookups

The Worker caches public paper results and lyrics inside the handlers with the Cache API. Complete results last three hours and confirmed misses last five minutes. Partial paper results last one minute. An empty search with a failed source returns 503 and bypasses storage. The outer responses remain private.

`PUBLIC_LOOKUPS` limits misses to 30 per minute per connecting IP, per endpoint and Cloudflare location. Reserve rate limit namespace `1002` for this binding. Node development has no Worker limiter or Cache API. Configure `EXAMCOOKER_API_KEY` to include ExamCooker in complete results.

Run the archive integration test with `TEST_PAPERS_DATABASE_URL` set to a disposable local PostgreSQL database. The test creates and drops its own schema.

```sh
pnpm exec tsx --test tests/papers-archive.integration.ts
```
