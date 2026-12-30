# Getting started

## What you need

- Node.js 22.12 or newer
- pnpm 10. The exact version is in `package.json`
- CockroachDB. The schema uses its types, so plain PostgreSQL does not work

## First run

```bash
pnpm install
cp .env.example .env
docker run -d --name assistant-db -p 26257:26257 cockroachdb/cockroach:latest-v25.4 start-single-node --insecure
docker exec assistant-db cockroach sql --insecure -e "CREATE DATABASE assistant; CREATE DATABASE knowledge"
pnpm generate
pnpm db:push
pnpm dev
```

`pnpm db:push` makes the tables from `prisma/schema.prisma`. There is no migrations folder. Check that `DATABASE_URL` is your own database before you run it.

## What each setting turns on

`.env.example` lists every setting. Leave out what you do not need.

| You want                | Set                                                                                                                                |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Chat without an account | `OPENAI_API_KEY`, `NEXTAUTH_SECRET`                                                                                                |
| Sign in with Google     | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. Allow `http://localhost:3000/api/auth/callback/google` at Google                       |
| Knowledge search        | `DATABASE_URL2`, then `pnpm seed:rag --chunk 200`. This calls OpenAI                                                               |
| Web and song search     | `PARALLEL_API_KEY`                                                                                                                 |
| Uploads                 | The four `R2_` settings and a private bucket                                                                                       |
| Past papers             | `PAPERS_DATABASE_URL` for our archive, `EXAMCOOKER_API_KEY` and the two `SHARED_PAPERS` settings for other sites. All are optional |
| VTOP                    | `VTOP_CREDENTIALS_KEY`, and the proxy from [Services](services.md) with a matching `VTOP_PROXY_API_KEY`                            |
| Study hub pages         | `ANTHROPIC_API_KEY`, or pick an OpenAI model in the control room                                                                   |
| The control room        | `RATE_LIMIT_ADMIN_EMAIL` with your address                                                                                         |

Emails, listening rooms and the overnight run need Cloudflare, so they are off under `pnpm dev`. Use the Worker preview for those.

## Try the real Worker

`pnpm dev` runs on Node. Production runs on Cloudflare's runtime, which behaves differently with connections and files. Before a change to `worker/`, `lib/runtime.ts` or anything that holds a connection, run the built Worker:

```bash
export CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE='postgresql://root:root@127.0.0.1:26257/assistant?sslmode=disable'
export CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_VECTOR_HYPERDRIVE='postgresql://root:root@127.0.0.1:26257/knowledge?sslmode=disable'
export CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_PAPERS_HYPERDRIVE='postgresql://root:root@127.0.0.1:26257/papers?sslmode=disable'
pnpm preview
node scripts/check-worker.mjs 4173
```

These addresses need a user name and a password, even when the database ignores the password. Secrets go in `.dev.vars`, which git ignores. The required names are in `cloudflare.config.ts`. Set `NEXTAUTH_URL` there to the preview's own address. `vite dev` does not work with this setup.

## Before you push

```bash
pnpm test
pnpm lint:comments
pnpm exec tsc --noEmit -p .
```

CI runs these, the tests that need a database, both builds and the checks of each service.

- **No comments in code.** `pnpm lint:comments` fails on a new one. Use a better name, or write the reason in a [decision record](adr/README.md).
- **Never test against the real VTOP.** The proxy has a stand-in. See [VTOP](vtop.md).
- Three tests need a throwaway database and skip themselves without one. CI runs them. [Scripts](scripts.md#tests-that-need-a-database) has the commands.
