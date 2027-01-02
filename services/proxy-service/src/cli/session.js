'use strict'

const { spawn } = require('child_process')
const fs = require('fs/promises')
const path = require('path')
const { trackChild } = require('../child-processes')
const { ProxyError } = require('./errors')
const { parseEnvelope } = require('./envelope')

function supportsSessions(runner) {
  runner.ensureBinary()
  return runner.sessionSupport ??= fs.readFile(runner.config.binaryPath).then(bytes => bytes.includes('cli-top-session-v1'))
}

const restedMs = 60_000
const idleMs = 14 * 60_000
const longestMs = 45 * 60_000
const graceMs = 5000

const stepsOf = stdout => stdout.split('\n').flatMap(line => {
  if (!line.startsWith('step {')) return []
  try {
    return [JSON.parse(line.slice(5))]
  } catch {
    return []
  }
})

async function runSession(runner, key, request, onSpawn) {
  const { collectDownloads, makeScrubber } = require('./runner')
  let session = runner.sessions.get(key)
  if (session && !session.busy) {
    const now = Date.now()
    if (now - session.since > longestMs || (request.write && now - session.used > restedMs)) {
      session.close()
      session = undefined
    } else {
      runner.sessions.delete(key)
      runner.sessions.set(key, session)
    }
  }
  const reused = !!session
  if (!session) {
    if (runner.sessions.size >= Math.min(32, runner.config.maxConcurrent * 3)) {
      const idle = Array.from(runner.sessions.values()).find(other => !other.busy)
      if (!idle) throw new ProxyError('busy')
      idle.close()
    }
    onSpawn()
    const { runDir, home } = await runner.prepareRunDir()
    const child = trackChild(spawn(runner.config.binaryPath, ['proxy', '--session'], {
      cwd: runDir, env: runner.buildEnv(home, runDir), stdio: ['pipe', 'pipe', 'ignore'],
    }))
    const close = () => {
      if (runner.sessions.get(key) === session) runner.sessions.delete(key)
      clearTimeout(session.idle)
      child.kill('SIGKILL')
    }
    session = { child, close, home, scrub: makeScrubber(runDir, home), since: Date.now() }
    runner.sessions.set(key, session)
    child.stdout.setEncoding('utf8')
    child.stdin.on('error', close)
    child.on('error', close)
    child.once('close', () => {
      close()
      fs.rm(runDir, { recursive: true, force: true }).catch(() => {})
    })
  }
  if (session.busy) throw new ProxyError('busy')
  session.busy = true
  clearTimeout(session.idle)
  const { child, home, close, scrub } = session
  const start = Date.now()
  const { username, password, cliCommand: command, args, timeoutMs, signal, progress } = request
  progress?.(reused ? 'reading vtop' : 'signing in')
  let stdout = ''
  const result = await new Promise(resolve => {
    const timer = setTimeout(() => finish({ timedOut: true }), timeoutMs)
    let grace
    const abort = () => (grace ??= setTimeout(() => finish({ timedOut: true }), request.finishPage ? graceMs : 0))
    const exited = exitCode => finish({ ...parseEnvelope(stdout), exitCode: exitCode || 1 })
    const receive = chunk => {
      stdout += chunk
      if (Buffer.byteLength(stdout) > runner.config.maxStdoutBytes) return finish({ timedOut: true, overflow: true })
      if (stdout.endsWith('\n')) {
        const parsed = parseEnvelope(stdout)
        if (parsed.envelope?.command === command) finish(parsed)
      }
    }
    function finish(value) {
      clearTimeout(timer)
      clearTimeout(grace)
      child.off('close', exited)
      child.stdout.off('data', receive)
      signal?.removeEventListener('abort', abort)
      resolve(value)
    }
    if (signal?.aborted) return abort()
    signal?.addEventListener('abort', abort, { once: true })
    child.once('close', exited)
    child.stdout.on('data', receive)
    child.stdin.write(JSON.stringify({ ...(!reused && { username, password }), command, args }) + '\n')
  })
  if (!result.envelope?.reg_no || result.envelope.error?.kind === 'session_expired') close()
  runner.noteVisit({ command: command === 'sync' ? args[args.indexOf('--commands') + 1] : command, ms: Date.now() - start, finished: !!result.envelope, reused, steps: stepsOf(stdout) })
  const downloads = result.envelope?.success ? await collectDownloads(home).catch(() => []) : []
  return {
    ...result, reused, downloads, scrub, durationMs: Date.now() - start,
    async cleanup() {
      await fs.rm(path.join(home, 'Downloads'), { recursive: true, force: true }).catch(close)
      session.busy = false
      session.used = Date.now()
      if (runner.sessions.get(key) === session) session.idle = setTimeout(close, idleMs)
    },
  }
}

module.exports = { supportsSessions, runSession }
