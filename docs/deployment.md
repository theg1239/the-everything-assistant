# Deployment

The site is one Cloudflare Worker, `the-everything-assistant`. The VTOP proxy is a second one with a container. Everything is done with the `cf` command line tool.

## Release

```bash
pnpm deploy:worker
```

This builds, carries last week's files over for tabs that are still open, releases, and then loads every new file from outside to make sure it arrived. It needs the settings from [Build settings](#build-settings) in the shell. It does not change the database or the knowledge base. If the site is down, set `SITE_IS_DOWN=1` to release without last week's files.

Before a release:

1. `staging` is green on GitHub.
2. If tables changed, they already exist in production. Add first, remove a release later. The old version keeps running for a moment.
3. If the proxy changed too, release the proxy first.

After a release, open the site, ask one question and look at `/mgmt`. Then push the same commit to `prod`, which is the default branch and closes the issues it mentions.

To go back, release the previous commit the same way.

## Release the proxy

```bash
cd services/proxy-service/cloudflare
npm ci
node_modules/.bin/cf deploy --containers-rollout immediate
```

Then open `/stats` once with the key. The first start after a release copies the image and takes up to 30 seconds, and a student should not be the one waiting. Later starts take about two. `place` in the answer should say `APAC`.

## Build settings

Read while building, so they must be in the shell:

| Name                                                            | What                                                  |
| --------------------------------------------------------------- | ----------------------------------------------------- |
| `HYPERDRIVE_ID`, `VECTOR_HYPERDRIVE_ID`, `PAPERS_HYPERDRIVE_ID` | The three databases                                   |
| `NEXT_PUBLIC_BASE_URL`                                          | `https://www.everything-assistant.com`                |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`                                | The bot check                                         |
| `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`           | Analytics                                             |
| `WORKER_OPTIONAL_BINDINGS`                                      | Names of the optional secrets that exist, with commas |

## Secrets

`cloudflare.config.ts` lists the names. The required ones are always checked, and the optional ones only when `WORKER_OPTIONAL_BINDINGS` names them. Values live on the Worker. To set or change them, put them in a JSON file outside the repository and add `--secrets-file <file>` to `cf deploy`.

Make keys with `openssl rand -base64 32`. **Back these up. Losing one cannot be undone:**

- `VTOP_CREDENTIALS_KEY` opens saved VTOP logins.
- `MFA_SECRETS_KEY` opens authenticator secrets.
- `NEXTAUTH_SECRET` signs sessions and email links. It also protects backup codes when `MFA_BACKUP_CODE_PEPPER` is not set.

To change one of the first two, move the old value to the same name with `_PREVIOUS` and set a new one. Rows are encrypted again as people use them, so keep the old value for a long time.

## Set up from nothing

1. **Databases.** Two CockroachDB databases, for the app and for knowledge, and a role that can only read the papers archive. Run `pnpm db:push` against the app database and `pnpm seed:rag` against the other.
2. **Hyperdrive.** One for each database. Keep the password out of your shell history.

   ```bash
   cf hyperdrive create --name tea-app --origin-scheme postgres --origin-host "$DB_HOST" --origin-port "$DB_PORT" --origin-database "$DB_NAME" --origin-user "$DB_USER" --origin-password "$DB_PASSWORD"
   cf hyperdrive edit "$HYPERDRIVE_ID" --caching-disabled
   ```

   Turn caching off for all three. With it on, a student can see old records after a change.

3. **Uploads.** A private R2 bucket called `the-everything-assistant-private-uploads`, with a rule that deletes `temp/` after 31 days.
4. **Email.** Verify `mail.everything-assistant.com` for Cloudflare Email Sending. The sender is in `lib/email/sender.mjs`.
5. **Bot check.** A Turnstile widget for the domain.
6. **Google.** Allow `https://www.everything-assistant.com/api/auth/callback/google`.
7. **Proxy**, then **app**.

The Worker creates its Durable Objects, workflow and five minute timer from `cloudflare.config.ts`. Do not rename `AccessState`, `ListeningRoom` or `Overnight`. A new name starts empty.

## Limits to know

- 30 seconds of CPU per request. Waiting for a model does not count.
- Public lookups allow 30 uncached requests a minute per address (`PUBLIC_LOOKUPS`). Complete paper results are cached for three hours.
- Container time is not covered by the account's spending cap.

## Checks

| Command                               | What it proves                                                       |
| ------------------------------------- | -------------------------------------------------------------------- |
| `node scripts/check-worker.mjs 4173`  | A local preview serves its pages and closes its database connections |
| `node scripts/check-access-state.mjs` | Limits hold under parallel requests, in the real runtime             |
| `node scripts/check-dream.mjs`        | The overnight workflow starts once                                   |
| `node scripts/check-release.mjs`      | Every file of the live release loads                                 |
