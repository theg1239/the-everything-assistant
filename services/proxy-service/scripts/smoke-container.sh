#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../../.."

image="vtop-proxy-smoke:$$"
container="vtop-proxy-smoke-$$"
cleanup() {
  docker rm -f "$container" >/dev/null 2>&1 || true
  docker image rm "$image" >/dev/null 2>&1 || true
}
trap cleanup EXIT
docker build --platform linux/amd64 -f services/proxy-service/Dockerfile -t "$image" .
docker image inspect "$image" --format '{{.Os}}/{{.Architecture}} {{.Size}} bytes'
export PROXY_API_KEY=$(openssl rand -hex 32)
export PROXY_TOKEN_SECRET=$(openssl rand -hex 32)
start=$(node -p 'Date.now()')
docker run -d --platform linux/amd64 --name "$container" -p 127.0.0.1::3001 \
  -e PROXY_API_KEY -e PROXY_TOKEN_SECRET \
  -e CLI_RETRY_ATTEMPTS=0 "$image" >/dev/null
base="http://$(docker port "$container" 3001/tcp)"
health=$(curl -fsS --retry-connrefused --retry-all-errors --retry 30 --retry-delay 1 --max-time 3 "$base/health")
node -e '
  const health = JSON.parse(process.argv[1])
  if (!health.binary || !health.commands || health.auth !== "shared-secret") process.exit(1)
  console.log("docker run to /health (1s polling):", Date.now() - Number(process.argv[2]), "ms")
' "$health" "$start"
docker exec "$container" sh -c 'test "$(id -u)" != 0 && test -x ./binary && test -s /etc/ssl/certs/ca-certificates.crt'
test "$(curl -sS -o /dev/null -w '%{http_code}' -X POST "$base/vtop")" = 401
curl -fsS -H "Authorization: Bearer $PROXY_API_KEY" "$base/stats" >/dev/null
for route in mcp mcp/messages oauth/authorize oauth/token .well-known/oauth-authorization-server; do
  test "$(curl -sS -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $PROXY_API_KEY" "$base/$route")" = 404
done
echo 'Container health, non-root user and API authentication passed'
