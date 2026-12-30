import { bindings, defineConfig, defineWorker, exports, triggers } from 'cf/config'

import { sender } from './lib/email/sender.mjs'

// cf validates every declared secret on deploy. Select integrations by name without embedding values.
const optionalSecrets = [
  'EXAMCOOKER_API_KEY',
  'FEEDBACK_USER_HASH_SECRET',
  'GITHUB_TOKEN',
  'MFA_BACKUP_CODE_PEPPER',
  'MFA_SECRETS_KEY_PREVIOUS',
  'PROXY_API_KEY',
  'SPOTIFY_CLIENT_ID',
  'SPOTIFY_CLIENT_SECRET',
  'TURNSTILE_SECRET_KEY',
  'VTOP_CREDENTIALS_KEY_PREVIOUS',
  'VTOP_PROXY_API_KEY',
]
const optionalSettings = [
  'APP_URL',
  'EMAIL_DAILY_LIMIT',
  'DREAM_DAILY_LIMIT',
  'AUTH_URL',
  'CHAT_DEBUG',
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
  'RAG_EMBEDDING_DIM',
  'RAG_EMBEDDING_MODEL',
  'RATE_LIMIT_ADMIN_EMAIL',
  'STREAM_ERRORS_TO_CHAT',
  'USER_RATE_LIMITING_ENABLED',
  'USER_RATE_LIMIT_REQUESTS_PER_DAY',
  'USER_RATE_LIMIT_REQUESTS_PER_HOUR',
  'USER_RATE_LIMIT_REQUESTS_PER_MINUTE',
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

function hyperdrive(
  key: 'HYPERDRIVE_ID' | 'VECTOR_HYPERDRIVE_ID' | 'PAPERS_HYPERDRIVE_ID',
  mode?: string
) {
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
    compatibilityFlags: ['nodejs_compat', 'global_fetch_strictly_public'],
    domains: ['www.everything-assistant.com', 'everything-assistant.com'],
    triggers: [triggers.scheduled({ schedule: '*/5 * * * *' })],
    limits: { cpuMs: 30000 },
    assets: { notFoundHandling: 'none' },
    exports: {
      AccessState: exports.durableObject({ storage: 'sqlite' }),
      ListeningRoom: exports.durableObject({ storage: 'sqlite' }),
      Overnight: exports.workflow({
        name: 'study-hub-overnight',
        defaultRetention: { successRetention: '1 day', errorRetention: '1 day' },
      }),
    },
    env: {
      ASSETS: bindings.assets(),
      EMAIL: bindings.sendEmail({ allowedSenderAddresses: [sender.email] }),
      UPLOADS: bindings.r2({ name: 'the-everything-assistant-private-uploads' }),
      // Reserve a separate bucket for a future shared cache. Uploads always stay in UPLOADS.
      ...(enabled.has('NEXT_INC_CACHE_R2_BUCKET')
        ? { NEXT_INC_CACHE_R2_BUCKET: bindings.r2({ name: 'the-everything-assistant-next-cache' }) }
        : {}),
      HYPERDRIVE: hyperdrive('HYPERDRIVE_ID', mode),
      VECTOR_HYPERDRIVE: hyperdrive('VECTOR_HYPERDRIVE_ID', mode),
      PAPERS_HYPERDRIVE: hyperdrive('PAPERS_HYPERDRIVE_ID', mode),
      PUBLIC_LOOKUPS: bindings.rateLimit({ namespace: '1002', simple: { limit: 30, period: 60 } }),
      GOOGLE_CLIENT_ID: bindings.secret(),
      GOOGLE_CLIENT_SECRET: bindings.secret(),
      MFA_SECRETS_KEY: bindings.secret(),
      NEXTAUTH_URL: bindings.secret(),
      NEXTAUTH_SECRET: bindings.secret(),
      OPENAI_API_KEY: bindings.secret(),
      ANTHROPIC_API_KEY: bindings.secret(),
      PARALLEL_API_KEY: bindings.secret(),
      VTOP_CREDENTIALS_KEY: bindings.secret(),
      ...optionalBindings,
    },
  }),
}))
