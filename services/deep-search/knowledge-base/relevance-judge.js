const { experimental_decide: decide, Experimental_DecisionRefusalError } = require('ai')
const logger = require('../utils/logger')

const DEFAULT_DECISION_MODEL_ID = 'gpt-6-luna'

const DEFAULT_RELEVANCE_THRESHOLD = 0.5

const MAX_SELECTED_RESULTS = 12
const MIN_SELECTED_RESULTS = 3

const MAX_QUESTIONS_PER_REQUEST = 400

const TITLE_MAX_CHARS = 160
const EXCERPT_MAX_CHARS = 600

function collapseWhitespace(value, maxChars) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxChars)
}

function candidateTitle(candidate) {
  const subreddit = candidate?.subreddit ? `r/${candidate.subreddit}` : 'Reddit'
  if (candidate?.type === 'post') {
    return collapseWhitespace(candidate.title, TITLE_MAX_CHARS) || `Post in ${subreddit}`
  }
  if (candidate?.type === 'comment') return `Comment in ${subreddit}`
  return `Excerpt from a ${subreddit} discussion`
}

function candidateExcerpt(candidate) {
  return collapseWhitespace(candidate?.content, EXCERPT_MAX_CHARS) || '[no text content]'
}

function buildRelevanceState(query) {
  return `A VIT Vellore student asked: ${JSON.stringify(String(query || '').trim())}`
}

function questionIdFor(index) {
  return `r${index}`
}

function buildRelevanceQuestions(candidates) {
  const questions = {}
  candidates.forEach((candidate, index) => {
    const id = questionIdFor(index)
    questions[id] = {
      type: 'boolean',
      instructions:
        `Search result ${id} — title: ${JSON.stringify(candidateTitle(candidate))}; ` +
        `excerpt: ${JSON.stringify(candidateExcerpt(candidate))}. ` +
        "Does this result contain information, experiences or advice that directly helps answer the student's question? " +
        'Count partial answers and closely related rules or facts as helpful. ' +
        'Results about a different topic or place do not count.',
    }
  })
  return questions
}

function createAbortSignal(timeoutMs) {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) return undefined
  return AbortSignal.timeout(timeoutMs)
}

function describeError(error) {
  if (!error) return 'unknown error'
  return error.message || String(error)
}

async function decideOnce({ model, state, questions, timeoutMs, maxRetries }) {
  const result = await decide({
    model,
    state,
    questions,
    maxRetries,
    abortSignal: createAbortSignal(timeoutMs),
  })
  return result.answers
}

async function judgeRelevance({ model, query, candidates, timeoutMs = 3000, maxRetries = 1 }) {
  const startedAt = Date.now()
  const list = Array.isArray(candidates) ? candidates.slice(0, MAX_QUESTIONS_PER_REQUEST) : []
  if (list.length === 0) return { ok: true, probabilities: [], refusedIndexes: [], latencyMs: 0 }

  const state = buildRelevanceState(query)
  const questions = buildRelevanceQuestions(list)
  const refused = new Set()

  try {
    let answers
    try {
      answers = await decideOnce({ model, state, questions, timeoutMs, maxRetries })
    } catch (error) {
      if (!Experimental_DecisionRefusalError.isInstance(error)) throw error

      const refusedIds = new Set(error.questionIds || [])
      logger.warn(
        `Decisions refused ${refusedIds.size}/${list.length} relevance questions (${[...refusedIds].join(', ')}); retrying without them`
      )
      const remaining = Object.fromEntries(
        Object.entries(questions).filter(([id]) => !refusedIds.has(id))
      )
      if (refusedIds.size === 0 || Object.keys(remaining).length === 0) throw error
      refusedIds.forEach(id => refused.add(id))
      answers = await decideOnce({ model, state, questions: remaining, timeoutMs, maxRetries: 0 })
    }

    const probabilities = list.map((_, index) => {
      const id = questionIdFor(index)
      if (refused.has(id)) return null
      const answer = answers[id]
      return answer?.type === 'boolean' && Number.isFinite(answer.probability)
        ? answer.probability
        : null
    })
    const refusedIndexes = list
      .map((_, index) => (refused.has(questionIdFor(index)) ? index : -1))
      .filter(index => index >= 0)

    return { ok: true, probabilities, refusedIndexes, latencyMs: Date.now() - startedAt }
  } catch (error) {
    const reason = Experimental_DecisionRefusalError.isInstance(error)
      ? `refused (${(error.questionIds || []).join(', ')})`
      : describeError(error)
    logger.error(
      `Decisions relevance call failed for ${list.length} candidates: ${reason}; falling back to retrieval order`
    )
    return { ok: false, reason, latencyMs: Date.now() - startedAt }
  }
}

function selectRelevantResults(
  scoredResults,
  {
    threshold = DEFAULT_RELEVANCE_THRESHOLD,
    maxResults = MAX_SELECTED_RESULTS,
    minResults = MIN_SELECTED_RESULTS,
  } = {}
) {
  const ranked = (Array.isArray(scoredResults) ? scoredResults : [])
    .map((result, order) => ({ result, order, p: Number(result?.relevanceScore) || 0 }))
    .sort((a, b) => b.p - a.p || a.order - b.order)

  const passing = ranked.filter(item => item.p >= threshold).slice(0, maxResults)
  const chosen = passing.length > 0 ? passing : ranked.slice(0, minResults)
  return chosen.map(item => item.result)
}

function countAboveThreshold(scoredResults, threshold = DEFAULT_RELEVANCE_THRESHOLD) {
  return (Array.isArray(scoredResults) ? scoredResults : []).filter(
    result => (Number(result?.relevanceScore) || 0) >= threshold
  ).length
}

function meanRelevance(results) {
  const list = Array.isArray(results) ? results : []
  if (list.length === 0) return 0
  return list.reduce((sum, result) => sum + (Number(result?.relevanceScore) || 0), 0) / list.length
}

module.exports = {
  DEFAULT_DECISION_MODEL_ID,
  DEFAULT_RELEVANCE_THRESHOLD,
  MAX_SELECTED_RESULTS,
  MIN_SELECTED_RESULTS,
  MAX_QUESTIONS_PER_REQUEST,
  buildRelevanceState,
  buildRelevanceQuestions,
  judgeRelevance,
  selectRelevantResults,
  countAboveThreshold,
  meanRelevance,
}
