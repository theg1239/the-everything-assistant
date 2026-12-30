declare namespace NodeJS {
  interface ProcessEnv {
    GOOGLE_CLIENT_ID: string
    GOOGLE_CLIENT_SECRET: string
    SPOTIFY_CLIENT_ID?: string
    SPOTIFY_CLIENT_SECRET?: string
    NEXTAUTH_SECRET: string
    NODE_ENV: 'development' | 'production' | 'test'
    OPENAI_API_KEY: string
    OPENAI_EMBEDDING_MODEL?: string
    OPENAI_MAX_OUTPUT_TOKENS?: string
    EXAMCOOKER_API_KEY?: string
    PARALLEL_API_KEY?: string
    VTOP_PROXY_URL?: string
    /** base64 32-byte AES-256-GCM key for stored VTOP passwords (`openssl rand -base64 32`). Required in production. */
    VTOP_CREDENTIALS_KEY?: string
    MFA_SECRETS_KEY?: string
    MFA_SECRETS_KEY_PREVIOUS?: string
    /** The previous VTOP_CREDENTIALS_KEY while rotating; rows are re-encrypted on read. */
    VTOP_CREDENTIALS_KEY_PREVIOUS?: string

    R2_ENDPOINT?: string
    R2_ACCESS_KEY_ID?: string
    R2_SECRET_ACCESS_KEY?: string
    R2_UPLOAD_BUCKET?: string
    R2_PUBLIC_BASE_URL?: string
  }
}
