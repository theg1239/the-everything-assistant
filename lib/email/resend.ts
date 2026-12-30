import { Resend } from 'resend'

const resendApiKey = process.env.RESEND_API_KEY?.trim()
export const resendFrom =
  process.env.RESEND_FROM || 'Everything Assistant <assistant@assist.nptelprep.in>'
export const resendClient = resendApiKey ? new Resend(resendApiKey) : null
