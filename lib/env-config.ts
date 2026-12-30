import { getAccessStore } from '@/lib/access-store'

export function validateEnvironmentConfig(): { isValid: boolean; errors: string[] } {
  const errors: string[] = []

  if (!process.env.OPENAI_API_KEY) {
    errors.push('OPENAI_API_KEY is not set.')
  }

  if (!getAccessStore()) {
    errors.push('AccessState Durable Object is required for rate limiting')
  }

  const numericConfigs = [
    'USER_RATE_LIMIT_REQUESTS_PER_MINUTE',
    'USER_RATE_LIMIT_REQUESTS_PER_HOUR',
    'USER_RATE_LIMIT_REQUESTS_PER_DAY',
  ] as const

  for (const config of numericConfigs) {
    const value = process.env[config]
    if (value && Number.isNaN(Number.parseInt(value, 10))) {
      errors.push(`${config} must be a valid number, got: ${value}`)
    }
  }

  const adminEmail = process.env.RATE_LIMIT_ADMIN_EMAIL
  if (adminEmail && !adminEmail.includes('@')) {
    errors.push('RATE_LIMIT_ADMIN_EMAIL must be a valid email address')
  }

  return {
    isValid: errors.length === 0,
    errors,
  }
}

export function getEnvironmentSummary() {
  return {
    hasAccessStore: Boolean(getAccessStore()),
    openaiApiKey: process.env.OPENAI_API_KEY ? 'Set' : 'Not set',
    admin: {
      email: process.env.RATE_LIMIT_ADMIN_EMAIL ? 'Configured' : 'Not configured',
    },
  }
}

export function isSMTPConfigured(): boolean {
  return !!(process.env.SMTP_EMAIL && process.env.SMTP_APP_PASSWORD)
}
