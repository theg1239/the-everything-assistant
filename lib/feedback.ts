import { Octokit } from '@octokit/rest'
import { getAccessStore } from '@/lib/access-store'
import type { Result } from '@/lib/action'
import type { FeedbackRequest } from '@/types/api/feedback'

function getRepoConfig() {
  const { GITHUB_TOKEN, GITHUB_REPO_OWNER, GITHUB_REPO_NAME } = process.env
  if (!GITHUB_TOKEN || !GITHUB_REPO_OWNER || !GITHUB_REPO_NAME) {
    return null
  }
  return { token: GITHUB_TOKEN, owner: GITHUB_REPO_OWNER, repo: GITHUB_REPO_NAME }
}

const encoder = new TextEncoder()

/**
 * Opaque, stable reference for the submitter. Issues may be public, so no name or
 * email is written; a keyed hash (not a plain one: student emails are guessable)
 * lets maintainers correlate submissions by recomputing it for a known user.
 */
async function submitterReference(identity: string): Promise<string> {
  const secret = process.env.FEEDBACK_USER_HASH_SECRET || process.env.NEXTAUTH_SECRET
  if (!secret) return 'a signed-in user'
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const digest = await crypto.subtle.sign('HMAC', key, encoder.encode(`feedback:${identity}`))
  const hex = Array.from(new Uint8Array(digest).slice(0, 8), byte =>
    byte.toString(16).padStart(2, '0')
  ).join('')
  return `user \`u_${hex}\``
}

export async function submitFeedback(
  userId: string,
  input: FeedbackRequest,
  signal?: AbortSignal
): Promise<Result<{ issueUrl: string }>> {
  if (!userId) return { ok: false, code: 'unauthorized' }
  const config = getRepoConfig()
  if (!config) return { ok: false, code: 'unavailable' }

  try {
    const store = getAccessStore()
    if (!store) return { ok: false, code: 'unavailable' }
    const count = await store
      .getByName(`feedback_rate:${userId}`)
      .consumeWindow({ max: 5, windowSeconds: 3600 })
    if (count === null) return { ok: false, code: 'limited' }
  } catch {
    return { ok: false, code: 'unavailable' }
  }

  const octokit = new Octokit({ auth: config.token })
  const contribution = input.type === 'contribution'
  const { title, body } = contribution ? input.contribution : input
  const issueTitle = contribution
    ? `KB Contribution: ${title || 'Chunk Updates'}`
    : `Feedback: ${title}`
  const issueBody = `**Submitted by:** ${await submitterReference(userId)}\n\n${body}`
  const labels = [contribution ? 'knowledge-base-contribution' : 'feedback']

  try {
    const response = await octokit.issues.create({
      request: { signal },
      owner: config.owner,
      repo: config.repo,
      title: issueTitle,
      body: issueBody,
      labels,
    })

    return { ok: true, data: { issueUrl: response.data.html_url } }
  } catch {
    return { ok: false, code: 'internal' }
  }
}
