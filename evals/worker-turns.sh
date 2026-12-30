#!/bin/bash
# Run in a clean checkout with three unused loopback ports, e.g. bash evals/worker-turns.sh 4379 4370 26479
set -euo pipefail
web=${1:?Worker port}
model=${2:?mock model port}
sql=${3:?CockroachDB port}
for port in "$web" "$model" "$sql"; do
  [[ "$port" =~ ^[0-9]+$ ]] || exit 1
done
[[ -f cloudflare.config.ts && ! -e .dev.vars && ! -e .env && ! -e .env.local ]] || exit 1
bundle=.cloudflare/output/v1/workers/default/bundle
db=$(docker run -d --rm --name "tea-turns-$$" -p "127.0.0.1:$sql:26257" cockroachdb/cockroach:latest-v25.4 start-single-node --insecure --store=type=mem,size=1GiB --cache=128MiB --max-sql-memory=128MiB)
cleanup() {
  if [[ -n ${preview:-} ]]; then
    kill "$preview" 2>/dev/null || true
    wait "$preview" || true
  fi
  if [[ -f "$bundle/turns-original.mjs" ]]; then
    mv "$bundle/turns-original.mjs" "$bundle/index.mjs"
    rm -f "$bundle/turns-offline.mjs"
  fi
  rm -f .dev.vars
  docker stop "$db" >/dev/null
}
trap cleanup EXIT
export DATABASE_URL="postgresql://root:root@127.0.0.1:$sql/defaultdb?sslmode=disable"
export DATABASE_URL2="$DATABASE_URL" NEXT_PUBLIC_BASE_URL="http://127.0.0.1:$web"
export CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE="$DATABASE_URL"
export CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_VECTOR_HYPERDRIVE="$DATABASE_URL"
export CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_PAPERS_HYPERDRIVE="$DATABASE_URL"
export WORKER_OPTIONAL_BINDINGS=PARALLEL_API_KEY,OPENAI_BASE_URL
export NEXT_TELEMETRY_DISABLED=1 WRANGLER_SEND_METRICS=false
cat >.dev.vars <<VARS
DATABASE_URL=$DATABASE_URL
DATABASE_URL2=$DATABASE_URL
NEXTAUTH_URL=$NEXT_PUBLIC_BASE_URL
NEXTAUTH_SECRET=local-test-only-not-a-real-secret-0123456789
GOOGLE_CLIENT_ID=fixture
GOOGLE_CLIENT_SECRET=fixture
OPENAI_API_KEY=fixture
OPENAI_BASE_URL=http://127.0.0.1:$model/v1
PARALLEL_API_KEY=fixture
VTOP_CREDENTIALS_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=
UPSTASH_REDIS_REST_URL=http://127.0.0.1:1
UPSTASH_REDIS_REST_TOKEN=fixture
VARS
pnpm build:worker
pnpm exec prisma db push
cat >"$bundle/turns-offline.mjs" <<JS
const local = globalThis.fetch.bind(globalThis)
globalThis.fetch = (input, options) => {
  const url = new URL(input.url ?? input)
  const origin = 'http://127.0.0.1:$model'
  if (url.origin === origin) return local(input, options)
  if (url.hostname === 'api.parallel.ai') {
    if (String(options?.body).includes('toolstop')) return local(origin + '/slow-search', options)
    return Response.json({search_id:'fixture', results:[{url:'https://example.invalid/notice',title:'Notice',excerpts:['Test']}]})
  }
  throw Error('Non-fixture request blocked')
}
JS
mv "$bundle/index.mjs" "$bundle/turns-original.mjs"
echo 'import "./turns-offline.mjs"; export * from "./turns-original.mjs"; export {default} from "./turns-original.mjs";' >"$bundle/index.mjs"
node_modules/.bin/vite preview --host 127.0.0.1 --port "$web" --strictPort &
preview=$!
for i in {1..25}; do
  kill -0 "$preview"
  if curl -fs -o /dev/null --max-time 3 "$NEXT_PUBLIC_BASE_URL/login"; then
    node evals/worker-turns.mjs "$web" "$model" "$sql"
    exit
  fi
  sleep 1
done
exit 1
