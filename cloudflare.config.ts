import { bindings, defineConfig, defineWorker } from 'cf/config'

// cf validates every declared secret on deploy. Select integrations by name without embedding values.
const optionalSecrets = [
  'CODEX_PROXY_AUTH_TOKEN',
  'DEEP_SEARCH_API_SECRET',
  'EXAMCOOKER_API_KEY',
  'FEEDBACK_USER_HASH_SECRET',
  'GITHUB_TOKEN',
  'MFA_BACKUP_CODE_PEPPER',
  'PARALLEL_API_KEY',
  'PROXY_API_KEY',
  'RESEND_API_KEY',
  'SMTP_APP_PASSWORD',
  'SPOTIFY_CLIENT_ID',
  'SPOTIFY_CLIENT_SECRET',
  'TURNSTILE_SECRET_KEY',
  'VTOP_CREDENTIALS_KEY_PREVIOUS',
  'VTOP_MCP_ACCESS_TOKEN',
  'VTOP_PROXY_API_KEY',
  'WA_SIGNING_SECRET',
  'WHATSAPP_BOT_API_KEY',
  'WHATSAPP_BOT_SIGNING_SECRET',
  'WHATSAPP_OAUTH_STATE_SECRET',
  'WHATSAPP_VTOP_MCP_ACCESS_TOKEN',
]
const optionalSettings = [
  'ALLOW_MCP_FALLBACK_TOKEN',
  'APP_URL',
  'AUTH_URL',
  'BRIEFING_APP_URL',
  'CHAT_DEBUG',
  'CODEX_APP_SERVER_MODEL',
  'CODEX_PROXY_TIMEOUT_MS',
  'CODEX_PROXY_URL',
  'DEBUG_PAPERS_CODECHEF',
  'DEBUG_SCRAPERS',
  'DECISION_MODEL_ID',
  'GITHUB_REPO_NAME',
  'GITHUB_REPO_OWNER',
  'GOOGLE_SITE_VERIFICATION',
  'GUEST_GLOBAL_DAILY_LIMIT',
  'GUEST_GLOBAL_WEB_SEARCH_DAILY_LIMIT',
  'GUEST_IP_DAILY_LIMIT',
  'GUEST_MAX_OUTPUT_TOKENS',
  'GUEST_MESSAGE_LIMIT',
  'GUEST_QUOTA_WINDOW_SECONDS',
  'GUEST_WEB_SEARCH_DAILY_LIMIT',
  'MAIN_APP_URL',
  'OPENAI_BASE_URL',
  'OPENAI_EMBEDDING_MODEL',
  'OPENAI_MAX_OUTPUT_TOKENS',
  'PAPERS_SERVICE_URL',
  'R2_PUBLIC_BASE_URL',
  'RAG_EMBEDDING_DIM',
  'RAG_EMBEDDING_MODEL',
  'RATE_LIMIT_ADMIN_EMAIL',
  'REDDIT_API_URL',
  'RESEND_BRIEFING_APP_URL',
  'RESEND_FROM',
  'SMTP_EMAIL',
  'SMTP_USER',
  'STREAM_ERRORS_TO_CHAT',
  'USER_RATE_LIMITING_ENABLED',
  'USER_RATE_LIMIT_REQUESTS_PER_DAY',
  'USER_RATE_LIMIT_REQUESTS_PER_HOUR',
  'USER_RATE_LIMIT_REQUESTS_PER_MINUTE',
  'VTOP_MCP_CLIENT_ID',
  'VTOP_MCP_URL',
  'VTOP_PROXY_URL',
  'WEBAUTHN_ORIGIN',
  'WEBAUTHN_RP_ID',
]
const enabled = new Set(process.env.WORKER_OPTIONAL_BINDINGS?.split(',').map(key => key.trim()))
const optionalBindings = Object.fromEntries(
  [...optionalSecrets, ...optionalSettings]
    .filter(key => enabled.has(key) || process.env[key])
    .map(key => [key, bindings.secret()])
)

function hyperdrive(key: 'HYPERDRIVE_ID' | 'VECTOR_HYPERDRIVE_ID', mode?: string) {
  // Local bindings use the CLI's direct-connection overrides. Never release placeholder IDs.
  if (!mode || mode === 'preview' || mode === 'development') {
    return bindings.hyperdrive({ id: '00000000000000000000000000000000' })
  }
  const id = process.env[key]
  if (!id || !/^[a-f0-9]{32}$/i.test(id) || /^0+$/.test(id)) {
    throw new Error(`Set ${key} to a provisioned Hyperdrive ID or build with --mode preview`)
  }
  return bindings.hyperdrive({ id })
}

// NEXT_PUBLIC_BASE_URL, NEXT_PUBLIC_POSTHOG_HOST and NEXT_PUBLIC_POSTHOG_KEY are build inputs.
export default defineConfig(({ mode }) => ({
  worker: defineWorker({
    name: 'the-everything-assistant',
    entrypoint: './worker/index.ts',
    compatibilityDate: '2026-12-17',
    compatibilityFlags: ['nodejs_compat'],
    limits: { cpuMs: 30000 },
    assets: { notFoundHandling: 'none' },
    env: {
      ASSETS: bindings.assets(),
      UPLOADS: bindings.r2({ name: 'the-everything-assistant' }),
      // Reserve a separate bucket for a future shared cache. Uploads always stay in UPLOADS.
      ...(enabled.has('NEXT_INC_CACHE_R2_BUCKET')
        ? { NEXT_INC_CACHE_R2_BUCKET: bindings.r2({ name: 'the-everything-assistant-next-cache' }) }
        : {}),
      HYPERDRIVE: hyperdrive('HYPERDRIVE_ID', mode),
      VECTOR_HYPERDRIVE: hyperdrive('VECTOR_HYPERDRIVE_ID', mode),
      GOOGLE_CLIENT_ID: bindings.secret(),
      GOOGLE_CLIENT_SECRET: bindings.secret(),
      NEXTAUTH_URL: bindings.secret(),
      NEXTAUTH_SECRET: bindings.secret(),
      OPENAI_API_KEY: bindings.secret(),
      UPSTASH_REDIS_REST_TOKEN: bindings.secret(),
      UPSTASH_REDIS_REST_URL: bindings.secret(),
      VTOP_CREDENTIALS_KEY: bindings.secret(),
      ...optionalBindings,
    },
  }),
}))
