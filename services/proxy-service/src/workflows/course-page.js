'use strict'

const STEP_NAMES = { semester: 'semester', course: 'course', faculty: 'faculty', materials: 'materials', confirm: 'confirm' }
const NEXT_STEP = { semester: 'course', course: 'faculty', faculty: 'materials', materials: 'download' }

function toLegacy(result) {
  const pending = typeof result.status === 'string' && result.status.startsWith('needs_')
  const stepName = pending && result.step ? STEP_NAMES[result.step.id] || result.step.id : 'complete'
  const files = Array.isArray(result.files) ? result.files : []
  const options = pending && result.step && Array.isArray(result.step.options)
    ? result.step.options.map(option => ({
        number: option.index,
        id: option.id,
        description: option.description ? `${option.label} - ${option.description}` : option.label,
        text: option.label,
        values: option.values,
      }))
    : undefined
  return {
    ...result,
    type: 'interactive-course-page',
    step: stepName,
    stepDetails: result.step,
    options,
    prompt: pending && result.step ? result.step.prompt : undefined,
    nextStep: pending ? NEXT_STEP[stepName] || 'complete' : 'complete',
    sessionData: result.continuation,
    interactiveState: pending ? 'waiting_for_input' : result.success ? 'completed' : 'error',
    completed: result.status === 'completed',
    canResume: pending,
    downloadInfo: {
      filesDownloaded: files.length,
      totalFiles: files.length,
      servedFiles: files.map(file => ({ name: file.name, downloadUrl: file.url, size: file.size, expiry: file.expiresAt })),
      files: files.map(file => ({ name: file.path || file.name, status: 'completed' })),
      bundle: result.bundle,
      errors: [],
    },
  }
}

function legacyFlags(raw = {}) {
  const flags = {}
  for (const [key, value] of Object.entries(raw || {})) {
    if (value === undefined || value === null || value === '') continue
    if (key === 'materialSelection') flags.materials = value
    else flags[key] = value
  }
  return flags
}

async function startLegacyWorkflow(service, { username, password, flags }) {
  const result = await service.execute({ command: 'course-page', username, password, flags: legacyFlags(flags) })
  return toLegacy(result)
}

async function continueLegacyWorkflow(service, { username, password, sessionData, selection }) {
  const choice = selection === '0' || selection === 0 ? 'all' : selection
  const result = await service.continueWorkflow({ continuation: sessionData, choice, username, password })
  return toLegacy(result)
}

module.exports = { toLegacy, legacyFlags, startLegacyWorkflow, continueLegacyWorkflow }
