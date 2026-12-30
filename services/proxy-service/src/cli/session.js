'use strict'

const { spawn } = require('child_process')
const fs = require('fs/promises')
const path = require('path')
const { trackChild } = require('../child-processes')
const { ProxyError } = require('./errors')
const { parseEnvelope } = require('./envelope')

// A stock binary must never see a speculative command, especially on a write.
// The protocol greeting is embedded in both the Go executable and the test fixture.
function supportsSessions(runner) {
  runner.ensureBinary()
  return runner.sessionSupport ??= fs.readFile(runner.config.binaryPath).then(bytes => bytes.includes('cli-top-session-v1'))
}

async function runSession(runner, key, request, onSpawn) {
  const { collectDownloads, makeScrubber } = require('./runner')
  let session = runner.sessions.get(key)
  if (!session) {
    if (runner.sessions.size >= Math.min(32, runner.config.maxConcurrent * 3)) {
      // A completed or abandoned task must not reserve capacity for the next 90 seconds.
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
    session = { child, close, home, scrub: makeScrubber(runDir, home), first: true }
    runner.sessions.set(key, session)
    const hard = setTimeout(close, 300000)
    child.stdout.setEncoding('utf8')
    child.stdin.on('error', close)
    child.on('error', close)
    child.once('close', () => {
      clearTimeout(hard)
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
  const first = session.first
  session.first = false
  progress?.(first ? 'signing in' : 'reading vtop')
  const result = await new Promise(resolve => {
    let stdout = ''
    const timer = setTimeout(() => finish({ timedOut: true }), timeoutMs)
    const abort = () => finish({ timedOut: true })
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
      child.off('close', exited)
      child.stdout.off('data', receive)
      signal?.removeEventListener('abort', abort)
      resolve(value)
    }
    if (signal?.aborted) return abort()
    signal?.addEventListener('abort', abort, { once: true })
    child.once('close', exited)
    child.stdout.on('data', receive)
    child.stdin.write(JSON.stringify({ ...(first && { username, password }), command, args }) + '\n')
  })
  if (command === 'sync' || !result.envelope || ['auth_failed', 'session_expired'].includes(result.envelope.error?.kind) ||
    /Session Timed Out/i.test(result.envelope.output + result.envelope.error?.message)) close()
  const downloads = result.envelope?.success ? await collectDownloads(home).catch(() => []) : []
  return {
    ...result, downloads, scrub, durationMs: Date.now() - start,
    async cleanup() {
      await fs.rm(path.join(home, 'Downloads'), { recursive: true, force: true }).catch(close)
      session.busy = false
      if (runner.sessions.get(key) === session) session.idle = setTimeout(close, 90000)
    },
  }
}

module.exports = { supportsSessions, runSession }
