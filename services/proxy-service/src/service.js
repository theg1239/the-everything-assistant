'use strict'

const { supportsSessions, runSession } = require('./cli/session')
const crypto = require('crypto')
const { ProxyError, kindInfo, KINDS } = require('./cli/errors')
const { parseSyncEntries } = require('./cli/envelope')
const { buildOptions, publicOption } = require('./cli/output')
const { ValidationError, normalizeValue, PARAMS, FORMATS } = require('./catalog')
const { TtlCache } = require('./cache')
const { deriveKey } = require('./workflow/token')

const MAX_RUNS_PER_REQUEST = 5
const DEFAULT_SYNC = ['profile', 'timetable', 'attendance', 'marks', 'cgpa', 'exams', 'da']
const RETRYABLE_KINDS = new Set(['vtop_unavailable', 'captcha_failed', 'cli_crashed', 'session_expired'])
const ID_RANGES = /^\s*\d+(\s*-\s*\d+)?(\s*,\s*\d+(\s*-\s*\d+)?)*\s*$/

const stable = value => JSON.stringify(Object.keys(value).sort().map(key => [key, value[key]]))

class VtopService {
  constructor({ config, catalog, runner, scheduler, cache, flight, files, tokens, logger }) {
    this.config = config
    this.catalog = catalog
    this.runner = runner
    this.scheduler = scheduler
    this.cache = cache
    this.flight = flight
    this.files = files
    this.tokens = tokens
    this.logger = logger
    this.credKey = deriveKey(config.tokenSecret, 'vtop-proxy/credential-key/v1')
    this.optionCache = new TtlCache({ maxEntries: 2000 })
    this.spawnWindows = new Map()
    this.counters = { spawns: 0, cacheHits: 0, retries: 0, autoSelections: 0 }
  }

  validateCredentials(username, password) {
    if (typeof username !== 'string' || !this.config.usernamePattern.test(username.trim())) {
      throw new ValidationError('username is not a valid VTOP username', 'username')
    }
    if (typeof password !== 'string' || !password || password.length > 128 || /[\u0000\r\n]/.test(password)) {
      throw new ProxyError('missing_credentials', 'A valid VTOP password is required.')
    }
    return { username: username.trim().toUpperCase(), password }
  }

  credentialKey(creds) {
    return crypto.createHmac('sha256', this.credKey).update(`${creds.username}\u0000${creds.password}`).digest('base64url')
  }

  checkSpawnBudget(userTag) {
    const { perUserLimit, perUserWindowMs } = this.config
    if (!perUserLimit || perUserLimit <= 0) return
    const now = Date.now()
    const recent = (this.spawnWindows.get(userTag) || []).filter(at => now - at < perUserWindowMs)
    if (recent.length >= perUserLimit) {
      const retryAfterMs = perUserWindowMs - (now - recent[0])
      throw new ProxyError('rate_limited', 'VTOP rate limit reached for this user. Please try again in a few minutes.', {
        retryAfterMs,
      })
    }
    recent.push(now)
    this.spawnWindows.set(userTag, recent)
  }

  async spawnOnce(entry, args, creds, userTag, { write, signal, progress }) {
    const onSpawn = () => {
      this.checkSpawnBudget(userTag)
      this.counters.spawns++
    }
    const timeoutMs = entry.kind === 'download' ? this.config.cliDownloadTimeoutMs : this.config.cliTimeoutMs
    const request = { cliCommand: entry.cliCommand, args, ...creds, timeoutMs, signal, progress, write }
    let outcome
    if (await supportsSessions(this.runner)) {
      outcome = await runSession(this.runner, this.credentialKey(creds), request, onSpawn)
    } else {
      if (entry.cliCommand.endsWith('-form')) throw new ProxyError('unsupported_command')
      onSpawn()
      progress?.('signing in')
      outcome = await this.runner.run(request)
    }
    try {
      return await this.normalizeOutcome(entry, outcome, userTag)
    } finally {
      await outcome.cleanup()
    }
  }

  async normalizeOutcome(entry, outcome, userTag) {
    const base = { cliDurationMs: outcome.durationMs }
    if (outcome.spawnError) {
      const missing = ['ENOENT', 'EACCES'].includes(outcome.spawnError.code)
      return { ...base, kind: 'error', error: { kind: missing ? 'cli_unavailable' : 'internal_error', message: kindInfo(missing ? 'cli_unavailable' : 'internal_error').message } }
    }
    if (outcome.timedOut) {
      const kind = outcome.overflow ? 'protocol_error' : 'timeout'
      return { ...base, kind: 'error', error: { kind, message: kindInfo(kind).message } }
    }
    const env = outcome.envelope
    if (!env) {
      const crashed = outcome.exitCode !== 0 || outcome.signal
      const kind = crashed ? 'cli_crashed' : 'protocol_error'
      this.logger.warn(`[service] ${entry.cliCommand}: ${outcome.problem}; exit=${outcome.exitCode} signal=${outcome.signal}`)
      return { ...base, kind: 'error', error: { kind, message: kindInfo(kind).message } }
    }

    const shaped = this.shapeEnvelope(env, outcome.scrub)
    const stored = entry.cliCommand !== 'sync' && outcome.downloads.length ? await this.files.ingest(outcome.downloads, { owner: userTag }) : []
    const inv = {
      ...base,
      ...shaped,
      version: env.version || null,
      regNo: env.reg_no || null,
      storedFiles: stored,
    }
    return this.classify(inv, env)
  }

  shapeEnvelope(env, scrub) {
    const structured = env.structured_data
    const lines = (structured?.messages || []).map(scrub)
    return {
      lines,
      links: structured?.links || [],
      tables: structured?.tables || [],
      selection: structured?.selection_requests?.[0],
      structured: structured ? { ...structured, messages: lines } : null,
      text: scrub(env.output || ''),
    }
  }

  classify(inv, { command, success, error }) {
    if (success && !error) return { ...inv, kind: 'ok' }
    if (error?.kind === 'selection_required' && inv.selection) return { ...inv, kind: 'selection' }
    if (command === 'sync' && error?.kind === 'partial_failure') return { ...inv, kind: 'ok', partial: true }
    if (error?.kind === 'confirmation_required') return { ...inv, kind: 'error', error }
    const kind = error && Object.hasOwn(KINDS, error.kind) ? error.kind : 'protocol_error'
    const message = ['invalid_input', 'conflict', 'not_found', 'unsupported_command'].includes(kind)
      ? error.message || kindInfo(kind).message
      : kindInfo(kind).message
    return { ...inv, kind: 'error', error: { ...error, kind, message } }
  }

  async invoke(entry, flags, creds, { fresh = false, signal, sessionId, progress } = {}) {
    const userTag = this.tokens.userTag(creds.username)
    const args = this.catalog.toCliArgs(flags)
    const write = this.catalog.isWrite(entry, flags)
    const key = `${this.credentialKey(creds)}|${entry.cliCommand}|${stable(flags)}`
    const cacheable = this.config.cacheEnabled && !write && entry.cacheTtlSeconds > 0

    if (cacheable && !fresh) {
      const hit = this.cache.get(key)
      if (hit) {
        this.counters.cacheHits++
        const storedFiles = (hit.value.storedFiles || []).filter(file => this.files.isAlive(file.id))
        return { ...hit.value, storedFiles, cached: true, cachedAt: new Date(hit.storedAt).toISOString(), queuedMs: 0 }
      }
    }

    const attemptOnce = () =>
      this.scheduler
        .schedule(userTag, () => this.spawnOnce(entry, args, creds, userTag, { write, signal, progress }), { signal })
        .then(({ value, queuedMs }) => ({ ...value, queuedMs }))

    const run = async () => {
      let attempts = 0
      for (;;) {
        attempts++
        const inv = await attemptOnce()
        const retry =
          !write && !signal?.aborted && (!sessionId || ['cli_crashed', 'session_expired'].includes(inv.error?.kind)) &&
          inv.kind === 'error' &&
          RETRYABLE_KINDS.has(inv.error.kind) &&
          attempts <= this.config.retryAttempts
        if (!retry) return { ...inv, attempts }
        this.counters.retries++
        await new Promise(resolve => setTimeout(resolve, 400 * attempts))
      }
    }

    const inv = write || sessionId ? await run() : await this.flight.run(key, run)
    if (inv.kind === 'ok' && cacheable && !inv.partial) {
      this.cache.set(key, inv, entry.cacheTtlSeconds * 1000, userTag)
    }
    if (inv.kind === 'ok' && write) this.cache.invalidateTag(userTag)
    return inv
  }

  baseResult(entry, inv, state) {
    const files = (inv && inv.storedFiles ? inv.storedFiles : []).map(meta => this.files.describe(meta))
    const result = {
      command: entry.command,
      cliCommand: entry.cliCommand,
      data: inv ? inv.text : '',
      output: inv ? inv.text : '',
      structured_data: inv ? inv.structured : null,
      tables: inv ? inv.tables : [],
      messages: inv ? inv.lines : [],
      links: inv ? inv.links : [],
      files,
      raw: false,
      progress: state ? state.history : [],
      meta: {
        version: inv ? inv.version : null,
        regNo: inv ? inv.regNo : null,
        cliDurationMs: inv ? inv.cliDurationMs || null : null,
        queuedMs: inv ? inv.queuedMs || 0 : 0,
        cached: Boolean(inv && inv.cached),
        cachedAt: inv && inv.cachedAt ? inv.cachedAt : null,
        shared: Boolean(inv && inv.shared),
        attempts: inv ? inv.attempts || 1 : 0,
        runs: state ? state.runs : 0,
        autoSelected: state ? state.autoSelected : [],
        flags: state ? state.flags : {},
      },
    }
    if (inv && inv.storedFiles && inv.storedFiles.length > 1) {
      const bundle = this.files.createBundle(inv.storedFiles, `${entry.command}-${new Date().toISOString().slice(0, 10)}`)
      result.bundle = this.files.describeBundle(bundle)
    }
    return result
  }

  errorResult(entry, error, inv, state) {
    const info = kindInfo(error.kind)
    return {
      ...(entry ? this.baseResult(entry, inv, state) : { command: null, data: '', output: '', meta: {} }),
      success: false,
      status: 'error',
      error: error.message || info.message,
      errorKind: error.kind,
      retryable: info.retryable,
      requiresCredentials: info.requiresCredentials,
      httpStatus: info.status,
      message: error.message || info.message,
      ...(error.field ? { field: error.field } : {}),
      ...(error.validIds ? { validIds: error.validIds } : {}),
      ...(error.retryAfterMs ? { retryAfterMs: error.retryAfterMs } : {}),
    }
  }

  completedResult(entry, inv, state) {
    const result = this.baseResult(entry, inv, state)
    const message = result.files.length
      ? `Downloaded ${result.files.length} file${result.files.length === 1 ? '' : 's'} from VTOP.`
      : this.catalog.isWrite(entry, state.flags) ? 'Request submitted successfully.' : `Fetched ${entry.title} from VTOP.`
    return { ...result, success: true, status: 'completed', message, httpStatus: 200 }
  }

  pendingResult(entry, inv, state, status, step, options) {
    const { token, jti } = this.tokens.seal({
      u: this.tokens.userTag(state.creds.username),
      un: state.creds.username,
      c: entry.command,
      f: state.flags,
      sessionId: state.sessionId,
      listing: state.listing || undefined,
      cf: state.confirmed || undefined,
      s: {
        param: step.id,
        kind: step.kind,
        label: step.label,
        multiple: step.multiple || undefined,
        type: step.kind === 'input' ? step.inputType : undefined,
        ids: options ? options.map(option => option.id) : undefined,
      },
      hist: state.history,
    })
    if (options) this.optionCache.set(jti, options, this.config.workflowTtlSeconds * 1000)
    const result = this.baseResult(entry, inv, state)
    return {
      ...result,
      success: true,
      status,
      step,
      continuation: token,
      message: step.prompt,
      data: step.prompt,
      output: step.prompt,
      httpStatus: 200,
    }
  }

  async execute({ command, username, password, flags, select, confirm, listing = false, form = false, sessionId, progress, fresh, signal }) {
    const entry = this.catalog.get(command)
    if (!entry || entry.command === 'sync') {
      return this.errorResult(null, new ProxyError('unsupported_command', `Unsupported command: ${command}`))
    }
    try {
      if (select !== undefined) {
        throw new ValidationError(
          '"select" is not supported. Pass exact flags (option indices), or call without them and choose option ids from the returned step via /vtop/continue.',
          'select'
        )
      }
      const creds = this.validateCredentials(username, password)
      const normalized = this.catalog.normalizeParams(entry, flags)
      if (typeof listing !== 'boolean' || (listing && (confirm || normalized.apply || normalized.confirm))) {
        throw new ValidationError('listing must be a boolean and cannot apply or confirm', 'listing')
      }
      if (sessionId !== undefined && (typeof sessionId !== 'string' || !/^[\w-]{16,64}$/.test(sessionId))) {
        throw new ValidationError('invalid session id', 'sessionId')
      }
      if (form && (!sessionId || !['leave', 'nightslip'].includes(entry.command) || normalized.apply || confirm)) {
        throw new ValidationError('form discovery is read only', 'form')
      }
      const state = { creds, listing, sessionId: sessionId || (await supportsSessions(this.runner) ? crypto.randomUUID() : undefined), progress, flags: normalized, confirmed: confirm === true, history: [], autoSelected: [], runs: 0 }
      return await this.drive(form ? { ...entry, cliCommand: entry.command + '-form', cacheTtlSeconds: 0 } : entry, state, { fresh, signal })
    } catch (error) {
      return this.errorResult(entry, toProxyError(error, this.logger))
    }
  }

  async continueWorkflow({ continuation, choice, username, password, signal }) {
    let entry
    try {
      const body = this.tokens.open(continuation, username ? String(username).trim().toUpperCase() : null)
      const creds = this.validateCredentials(username || body.un, password)
      entry = this.catalog.get(body.c)
      if (!entry) throw new ProxyError('token_invalid')
      const state = {
        creds,
        flags: body.f || {},
        sessionId: body.sessionId,
        listing: body.listing,
        confirmed: Boolean(body.cf),
        history: body.hist || [],
        autoSelected: [],
        runs: 0,
      }
      const step = body.s || {}
      const cachedOptions = this.optionCache.get(body.jti)
      const options = cachedOptions ? cachedOptions.value : null
      const ids = step.ids || (options ? options.map(option => option.id) : null)

      if (step.kind === 'confirm') {
        if (typeof choice !== 'boolean') {
          throw new ValidationError(`choice must be true (confirm) or false (cancel) for "${step.label}"`, 'choice')
        }
        if (!choice) {
          return { ...this.baseResult(entry, null, state), success: true, status: 'cancelled', message: 'Not confirmed; nothing was submitted.', httpStatus: 200 }
        }
        state.confirmed = true
        if (step.param === 'confirm') state.flags.confirm = true
        state.history.push({ step: step.param, label: step.label, choice: 'Confirmed', value: true })
      } else if (step.kind === 'input') {
        if (ids && ids.length) {
          const id = typeof choice === 'number' ? String(choice) : choice
          if (typeof id !== 'string' || !ids.includes(id)) {
            throw new ValidationError(`${describeChoice(choice)} is not a valid ${step.label}. Valid ids: ${ids.join(', ')}`, 'choice', { validIds: ids })
          }
          state.flags[step.param] = normalizeValue(step.param, id)
        } else {
          if (choice === undefined || choice === null || choice === '') throw new ValidationError(`A value for ${step.label} is required`, 'choice')
          state.flags[step.param] = normalizeValue(step.param, choice)
        }
        const option = options && options.find(candidate => candidate.id === state.flags[step.param])
        state.history.push({ step: step.param, label: step.label, choice: option ? option.label : String(state.flags[step.param]), value: state.flags[step.param] })
      } else if (step.kind === 'select') {
        if (!ids) throw new ProxyError('token_invalid')
        const picked = parseSelectChoice(step, choice, ids)
        state.flags[step.param] = picked.value
        state.history.push({ step: step.param, label: step.label, choice: describeSelection(picked, options), value: picked.ids })
      } else {
        throw new ProxyError('token_invalid')
      }
      return await this.drive(entry, state, { signal })
    } catch (error) {
      return this.errorResult(entry, toProxyError(error, this.logger))
    }
  }

  async drive(entry, state, { fresh, signal } = {}) {
    if (state.listing) {
      const final = entry.steps.at(-1)?.param
      if (state.flags.confirm || state.flags.apply || (entry.kind === 'download' && state.flags[final] !== undefined)) {
        throw new ValidationError('a listing cannot download or submit', 'listing')
      }
    }
    let inv = null
    while (state.runs < MAX_RUNS_PER_REQUEST) {
      if (state.flags.apply) {
        const required = entry.cliCommand === 'leave'
          ? ['leaveCode', 'visitingPlace', 'reason', 'fromDate', 'fromTime', 'toDate', 'toTime']
          : ['details', 'fromDate', 'fromTime', 'toDate', 'toTime', 'costCentreId', 'appliedTo', 'roomTypeId', 'eventId']
        const missing = required.find(name => !state.flags[name])
        if (missing) return this.inputStep(entry, state, missing, true)
      }
      if (this.catalog.isWrite(entry, state.flags) && entry.writeWhen === 'apply' && !state.confirmed) {
        return this.pendingResult(entry, null, state, 'needs_confirmation', confirmationStep(entry, state.flags), null)
      }

      state.runs++
      inv = await this.invoke(entry, state.flags, state.creds, { fresh, signal, sessionId: state.sessionId, progress: state.progress })

      if (inv.kind === 'ok') {
        return this.completedResult(entry, inv, state)
      }

      if (inv.kind === 'error') {
        const pending = this.inputStepFromError(entry, inv, state)
        if (pending) return pending
        return this.errorResult(entry, inv.error, inv, state)
      }

      const selection = inv.selection
      const step = this.catalog.stepFor(entry, selection.subject)
      if (!step) {
        this.logger.warn(`[service] ${entry.command}: unmapped selection subject`)
        return this.errorResult(entry, { kind: 'protocol_error', message: kindInfo('protocol_error').message }, inv, state)
      }
      if (entry.writeWhen === 'confirm') {
        delete state.flags.confirm
        state.confirmed = false
      }
      delete state.flags[step.param]
      const options = buildOptions(selection.table)
      const isData = entry.selectionIsData && entry.steps[0] === step
      if (options.length === 1 && step.param !== 'semester' && !isData && !state.listing) {
        this.autoSelect(state, step, options[0])
        continue
      }
      return this.pendingResult(entry, inv, state, 'needs_selection', selectStep(step, options, step.select === 'fuzzy' ? selection.query : undefined), options)
    }
    return this.errorResult(entry, { kind: 'execution_error', message: 'The VTOP workflow did not converge.' }, inv, state)
  }

  autoSelect(state, step, option) {
    state.flags[step.param] = step.select === 'multi' ? option.id : option.index
    state.history.push({ step: step.param, label: step.label, choice: option.label, value: [option.id], auto: true })
    state.autoSelected.push({ step: step.param, choice: option.label, value: option.id })
    this.counters.autoSelections++
  }

  inputStepFromError(entry, inv, state) {
    const { kind, field, missing, options } = inv.error
    if (kind === 'confirmation_required' && entry.params.includes('confirm')) {
      return this.pendingResult(entry, inv, state, 'needs_confirmation', {
        id: 'confirm',
        kind: 'confirm',
        label: 'Confirm registration',
        prompt: 'Register for the selected facility? This submits the registration on VTOP. Continue with choice true to register or false to cancel.',
        multiple: false,
        options: [],
      }, null)
    }
    if (kind !== 'invalid_input' || !field) return null
    const param = entry.params.find(name => PARAMS[name].cli === field)
    return param ? this.inputStep(entry, state, param, missing, options, inv) : null
  }

  inputStep(entry, state, param, missing, choices, inv) {
    const options = choices?.length ? choices.map(({ value, label }, i) => ({
      id: value,
      index: i + 1,
      label: label && label !== value ? `${label} (${value})` : value,
      cells: { VALUE: value, LABEL: label },
    })) : null
    state.confirmed = false
    delete state.flags[param]
    const spec = PARAMS[param]
    const label = humanize(param)
    const view = {
      id: param,
      kind: 'input',
      label,
      prompt: options
        ? `Choose ${label.toLowerCase()}: continue with one of the option ids.`
        : `${missing ? 'Provide' : 'Correct'} ${label.toLowerCase()} (${FORMATS[spec.type]}).`,
      multiple: false,
      inputType: options ? 'option' : spec.type,
      format: options ? 'one of options[].id' : FORMATS[spec.type],
      ...(spec.description ? { description: spec.description } : {}),
      options: options ? options.map(publicOption) : [],
    }
    return this.pendingResult(entry, inv, state, 'needs_input', view, options)
  }

  async sync({ username, password, commands, flags, fresh, onEntry, signal }) {
    const started = Date.now()
    const creds = this.validateCredentials(username, password)
    const requested = Array.isArray(commands) && commands.length ? commands : DEFAULT_SYNC
    const entries = requested.map(name => {
      const entry = this.catalog.get(String(name))
      if (!entry || !entry.sync) throw new ValidationError(`Unsupported sync command: ${name}`, 'commands')
      return entry
    })
    const syncEntry = this.catalog.get('sync')
    const shared = this.catalog.normalizeParams(syncEntry, flags || {})
    if (shared.semester === 'list') throw new ValidationError('List semesters on a single command', 'semester')
    const userTag = this.tokens.userTag(creds.username)
    const ck = this.credentialKey(creds)
    const results = []
    const emit = entry => {
      results.push(entry)
      if (onEntry) onEntry(entry)
    }

    const pending = []
    for (const entry of entries) {
      const own = Object.fromEntries(Object.entries(shared).filter(([key]) => entry.params.includes(key)))
      const key = `${ck}|${entry.cliCommand}|${stable(own)}`
      const hit = !fresh && this.config.cacheEnabled ? this.cache.get(key) : undefined
      if (hit) {
        this.counters.cacheHits++
        emit(this.syncEntry(entry, { ...hit.value, cached: true, cachedAt: new Date(hit.storedAt).toISOString() }))
      } else pending.push({ entry, key })
    }

    if (pending.length) {
      const cliCommands = [...new Set(pending.map(p => p.entry.cliCommand))]
      const settle = (command, inv) => {
        for (const item of pending) {
          if (item.done || item.entry.cliCommand !== command) continue
          item.done = true
          if (inv.kind === 'ok' && item.entry.cacheTtlSeconds > 0 && this.config.cacheEnabled) {
            this.cache.set(item.key, inv, item.entry.cacheTtlSeconds * 1000, userTag)
          }
          emit(this.syncEntry(item.entry, inv))
        }
      }
      const run = () =>
        this.scheduler
          .schedule(userTag, () => this.spawnSync(syncEntry, cliCommands, shared, creds, userTag, { settle, signal }), { signal })
          .then(({ value }) => value)
      const outcome = await this.flight.run(`${ck}|sync|${cliCommands.join(',')}|${stable(shared)}`, run)
      const missing = outcome.error || { kind: 'protocol_error', message: 'cli-top returned no result for this command' }
      for (const command of cliCommands) settle(command, outcome.byCommand.get(command) || { kind: 'error', error: missing })
    }
    const firstError = results.find(r => !r.success)
    return {
      success: results.every(r => r.success),
      startedAt: new Date(started).toISOString(),
      durationMs: Date.now() - started,
      results,
      ...(firstError && results.every(r => !r.success) ? { error: firstError.error, errorKind: firstError.errorKind } : {}),
    }
  }

  async spawnSync(syncEntry, cliCommands, shared, creds, userTag, { settle, signal }) {
    const onSpawn = () => {
      this.checkSpawnBudget(userTag)
      this.counters.spawns++
    }
    const byCommand = new Map()
    const sessions = await supportsSessions(this.runner)
    if (!sessions) onSpawn()
    const key = this.credentialKey(creds)
    const visits = sessions ? cliCommands.map(command => [command]) : [cliCommands]
    for (const commands of visits) {
      if (signal?.aborted) return { byCommand, error: { kind: 'busy', message: 'Request cancelled' } }
      const request = {
        cliCommand: 'sync',
        args: [...this.catalog.toCliArgs(shared), '--commands', commands.join(',')],
        username: creds.username,
        password: creds.password,
        timeoutMs: this.config.cliTimeoutMs * 2,
        signal,
        finishPage: true,
      }
      const read = async () => {
        const outcome = sessions ? await runSession(this.runner, key, request, onSpawn) : await this.runner.run(request)
        try {
          return { outcome, top: await this.normalizeOutcome(syncEntry, outcome, userTag) }
        } finally {
          await outcome.cleanup()
        }
      }
      let { outcome, top } = await read()
      if (outcome.reused && top.kind === 'error' && !signal?.aborted && ['session_expired', 'cli_crashed'].includes(top.error.kind)) {
        ;({ outcome, top } = await read())
      }
      if (top.kind === 'error') return { byCommand, error: top.error }
      for (const raw of parseSyncEntries(outcome.envelope.structured_data)) {
        const shaped = this.shapeEnvelope(raw, outcome.scrub)
        const inv = this.classify(
          { ...shaped, version: top.version, regNo: top.regNo, storedFiles: [], cliDurationMs: top.cliDurationMs },
          raw
        )
        byCommand.set(raw.command, inv)
        settle(raw.command, inv)
      }
    }
    return { byCommand }
  }

  syncEntry(entry, inv) {
    const asData = inv.kind === 'selection' && entry.selectionIsData
    if (inv.kind === 'ok' || asData) {
      const result = { ...this.baseResult(entry, inv, null), success: true, status: asData ? 'needs_selection' : 'completed', message: `Fetched ${entry.title} from VTOP.` }
      return {
        command: entry.command,
        success: true,
        cached: Boolean(inv.cached),
        result,
        output: result.output,
        structured_data: result.structured_data,
      }
    }
    const error = inv.kind === 'selection' ? { kind: 'invalid_input', message: 'This command needs a selection; run it individually.' } : inv.error
    return {
      command: entry.command,
      success: false,
      cached: false,
      error: error.message,
      errorKind: error.kind,
      retryable: kindInfo(error.kind).retryable,
    }
  }

  stats() {
    return {
      ...this.counters,
      cache: this.cache.stats(),
      singleFlight: this.flight.stats(),
      scheduler: this.scheduler.stats(),
      files: this.files.stats(),
      visits: this.runner.visits,
      upSeconds: Math.round(process.uptime()),
      place: [process.env.CLOUDFLARE_LOCATION, process.env.CLOUDFLARE_REGION, process.env.CLOUDFLARE_COUNTRY_A2],
    }
  }
}

function toProxyError(error, logger) {
  if (error instanceof ProxyError || error instanceof ValidationError) return error
  logger.error('[service] unexpected error')
  return new ProxyError('internal_error')
}

function humanize(param) {
  return param.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, c => c.toUpperCase())
}

function selectStep(step, options, query) {
  const multiple = step.select === 'multi'
  const what = step.label.toLowerCase()
  const ask = multiple
    ? `Choose ${what}: continue with option ids (e.g. ["1","3"] or "1,3-5") or "all".`
    : `Choose one ${what}: continue with its option id.`
  return {
    id: step.param,
    kind: 'select',
    label: step.label,
    prompt: query ? `cli-top's search for "${query}" did not identify a single ${what}. ${ask}` : ask,
    multiple,
    ...(query ? { cliQuery: query } : {}),
    options: options.map(publicOption),
  }
}

const describeChoice = choice => (typeof choice === 'string' ? `"${choice}"` : JSON.stringify(choice) || String(choice))

function parseSelectChoice(step, choice, ids) {
  const reject = () => {
    const how = step.multiple ? 'option ids (string, array, or range like "1,3-5") or "all"' : 'exactly one option id'
    return new ValidationError(`${describeChoice(choice)} is not a valid choice for ${step.label}; expected ${how}. Valid ids: ${ids.join(', ')}`, 'choice', {
      validIds: step.multiple ? [...ids, 'all'] : ids,
    })
  }
  const isId = value => (typeof value === 'string' || (typeof value === 'number' && Number.isInteger(value))) && ids.includes(String(value))
  let picked
  if (step.multiple) {
    if (choice === 'all') return { value: '0', ids: 'all' }
    if (Array.isArray(choice)) {
      if (!choice.length || !choice.every(isId)) throw reject()
      picked = choice.map(String)
    } else if (typeof choice === 'number' && isId(choice)) {
      picked = [String(choice)]
    } else if (typeof choice === 'string' && ID_RANGES.test(choice)) {
      picked = []
      for (const part of choice.replace(/\s+/g, '').split(',')) {
        const [a, b] = part.split('-').map(n => parseInt(n, 10))
        if (b !== undefined && b < a) throw reject()
        for (let i = a; i <= (b === undefined ? a : b); i++) picked.push(String(i))
      }
      if (!picked.every(isId)) throw reject()
    } else throw reject()
    const unique = [...new Set(picked)].sort((x, y) => parseInt(x, 10) - parseInt(y, 10))
    return { value: unique.join(','), ids: unique }
  }
  const single = Array.isArray(choice) && choice.length === 1 ? choice[0] : choice
  if (!isId(single)) throw reject()
  return { value: parseInt(String(single), 10), ids: [String(single)] }
}

function describeSelection(picked, options) {
  if (picked.ids === 'all') return 'All'
  const labels = picked.ids.map(id => {
    const option = options && options.find(candidate => candidate.id === id)
    return option ? option.label : `#${id}`
  })
  return labels.length > 3 ? `${labels.slice(0, 3).join(', ')} +${labels.length - 3} more` : labels.join(', ')
}

function confirmationStep(entry, flags) {
  const summary = Object.fromEntries(Object.entries(flags).filter(([key]) => key !== 'apply'))
  const lines = Object.entries(summary).map(([key, value]) => `${humanize(key)}: ${value}`)
  return {
    id: 'apply',
    kind: 'confirm',
    label: `Submit ${entry.command} application`,
    prompt: `This will submit a ${entry.command} application on VTOP${lines.length ? ` with:\n${lines.join('\n')}` : ''}.\nContinue with choice true to submit or false to cancel.`,
    multiple: false,
    summary,
    options: [],
  }
}

module.exports = { VtopService, parseSelectChoice }
