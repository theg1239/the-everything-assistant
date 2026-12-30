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
- `UPLOADS` requires a private `the-everything-assistant-private-uploads` R2 bucket. Keep public access disabled. Use `R2_PRIVATE_UPLOAD_BUCKET` for Node development. The app serves files to their owner and grants the model five minutes of read access. Existing public files require separate migration.
- `NEXT_INC_CACHE_R2_BUCKET` reserves `the-everything-assistant-next-cache` for future shared caching. Leave it out of `WORKER_OPTIONAL_BINDINGS` until a cache adapter needs it. The base port uses no shared route cache.

## Sign-in and VTOP

Generate `MFA_SECRETS_KEY` with `openssl rand -base64 32`. Keep it separate from `VTOP_CREDENTIALS_KEY` and back it up. To rotate, set the optional `MFA_SECRETS_KEY_PREVIOUS` to the old value and install a new current key. A successful authenticator check upgrades a legacy plaintext secret or re-encrypts an old secret. Keep the previous key until all affected accounts have migrated. Pending authenticator setup also requires the session that started it.

Verify `mail.everything-assistant.com` for Cloudflare Email Sending. The `EMAIL` binding allows only `assistant@mail.everything-assistant.com`. Without the binding, email MFA is unavailable and scheduled delivery stops. If delivery is unavailable, existing factors stay enrolled and students can use backup codes. Check `WEBAUTHN_ORIGIN` and `WEBAUTHN_RP_ID` against the public origin and domain. Configure an HTTPS `VTOP_PROXY_URL` and `VTOP_PROXY_API_KEY` for production.

## Daily briefing

Set `DREAM_DAILY_LIMIT` to the maximum number of students to start per India day. A missing or invalid limit disables overnight work. The five-minute cron spreads starts across the 75 to 105 minutes before the chosen time. The `Overnight` Workflow reserves a slot for one student and day before sync. A link, opt-in, hub visit or confirmed email vote within two weeks keeps it active. Passive opens are not tracked. Workflow results contain booleans and expire after one day.

Anyone can sign in with a six digit code sent to their email. It needs the `EMAIL` binding and uses the same Turnstile keys as guest chat. A code lasts 10 minutes, works once, only in the browser that asked, and stops after five wrong tries. Codes are capped at 12 a day for an address and 500 a day in total. Someone who later uses Google with the same Gmail or Workspace address reaches the same account. Other second steps are still asked for.

`EMAIL_DAILY_LIMIT` separately caps mail attempts per UTC day. Overnight mail stops at 75% to leave room for sign-in codes. Without this setting only verification codes can be sent. Use the app’s HTTPS origin as `NEXTAUTH_URL`. Links are signed with `NEXTAUTH_SECRET`. A GET only displays a confirmation. A confirmed POST records a vote or unsubscribes. Standard one-click unsubscribe POSTs also work.

A send claim is final. A provider timeout can mean the provider already accepted the message. Leave `claimed` and `uncertain` rows alone to avoid mailing a student twice. A crash between claim and send can lose that email.

Run `node_modules/.bin/tsx evals/dream.ts` to simulate five mornings per student. Prefix the command with `ONLY=first-link NIGHTS=2` for a shorter run. The report counts page forms and compares the words on each page with the day before, other students, and the same student with or without chat and memory context. Add `--real` with `OPENAI_API_KEY` set for paid model calls against the same synthetic inputs. Add `--out=/tmp/dream-results` to choose an output directory. The report estimates model cost with the per-million rates recorded in it. The checks count rejected drafts as well as final work. The mock deliberately proposes an unknown fact once per five-day sequence. Its scripted answers do not measure model quality.

## Access state

The Worker exports `AccessState` with SQLite storage in `cloudflare.config.ts`. The app calls its own namespace through `cloudflare:workers` exports. The class name identifies the namespace. Keep it stable across releases. No external cache credentials or database migrations are needed. At cutover, counters start empty and users with MFA must verify again.

Run `node scripts/check-access-state.mjs` after `pnpm build:worker`. It loads the compiled class into an isolated local workerd, races 32 requests per operation and times successful chat writes. It needs no model or database connection. Plain `pnpm dev` uses process-local memory shared by the Node handlers. Restarting clears it. Production Node has no fallback. Missing storage blocks protected operations. The admin status reports configuration only.

Each named object keeps one record in [SQLite-backed storage](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/). Each operation checks expiry on read. The first write schedules a cleanup alarm. The alarm deletes idle state or reschedules itself if later writes extended the lifetime.

- A signed-in chat consumes the minute, hour and day buckets together in one RPC and one row write. Defaults are 10, 100 and 1,000. Each bucket refills continuously and spends independently. A session with MFA also needs a read by session-token hash. Separate model operations such as title generation can consume additional tokens.
- A guest spends one of two messages per 24 hours and updates its chat buckets in the same row. An eligible cookie then spends a slot on the shared IP hash, default 20 per 24 hours. That totals two RPCs and two row writes on success. An exhausted cookie skips the IP call. An IP rejection or upstream failure does not refund the cookie.
- Feedback allows five submissions per hour. Verification attempts use separate per-user and per-user-plus-IP windows. Fixed windows start on first use. Rejections do not extend them.
- Email code hashes, TOTP replay markers, WebAuthn challenges and session verification expire independently of chat limits. A code or challenge can be redeemed once. Missing or unreadable verification leaves MFA pending.
- Menu data stays in memory for one hour per endpoint. Each isolate keeps up to 64 query embeddings keyed by the hash of the model and query. Cold isolates fetch from the upstream source.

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
