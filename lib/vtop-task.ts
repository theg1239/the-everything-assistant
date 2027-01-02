import { nanoid } from 'nanoid'
import capabilities from '@/hub-capabilities.json'
import { z } from 'zod'
import { prisma } from './prisma'
import { pauseLogin, whenFree, withCampusLogin, type Login } from './campus/login'
import { queryCampus } from './campus/query'
import { readCampus } from './campus/store'
import { listVTOPSnapshots } from './vtop-snapshots'
import { attendanceAdvice, codeOf, overallAttendance } from './campus/brief'
import { campusPart, normalizePart, timetableSections } from './campus/normalize'
import { dayMs, indiaDay } from './campus/time'
import {
  intent,
  taskCard,
  type Choice,
  type Intent,
  type TaskCard,
  type StudentAction,
} from './vtop-contract'
import { vtopOptionSchema, type VtopCommand, type VtopProxyResult } from './vtop-schema'
import { callTaskProxy, type VtopRunRequest } from './vtop-proxy'
import { AUTH_REJECTED_ERROR_KINDS } from './vtop-errors'
import { chooseRows, identity } from './vtop-resolve'
import { facilities, formError, formFields, receipt } from './vtop-forms'
import { priced } from './utils'
import { keepFiles } from './vtop-files'

const stored = z.object({
  input: intent,
  card: taskCard,
  account: z.string().optional(),
  gradeTerms: z.array(z.string()).optional(),
  chosen: z.record(z.string(), z.array(vtopOptionSchema)),
  before: z
    .object({ card: taskCard, chosen: z.record(z.string(), z.array(vtopOptionSchema)) })
    .optional(),
  attempted: z.boolean().default(false),
})
type State = z.infer<typeof stored>
type Context = {
  userId: string
  signal?: AbortSignal
  progress?: (message: string) => void
  request?: string
  saveFiles?: typeof keepFiles
  choose?: typeof chooseRows
}
type Run = (
  body: Omit<VtopRunRequest, 'username' | 'password' | 'sessionId'>
) => Promise<VtopProxyResult>
type View = Omit<TaskCard, 'taskId' | 'command' | 'revision'>
type Picked = State['chosen'][string]
const labelOf = (picked: Picked) =>
  picked.length > 1 ? picked.length + ' files' : picked[0]!.label
const choiceOf = (field: string, picked: Picked, list: Pick<Choice, 'options' | 'multiple'>) => ({
  field,
  label:
    field === 'materials'
      ? picked.length + (picked.length === 1 ? ' file' : ' files')
      : labelOf(picked),
  picked: picked.map(option => option.id),
  options: list.options,
  multiple: list.multiple,
})
function takeBack(state: State) {
  if (!state.before) return false
  const { taskId, revision, command } = state.card
  state.card = { ...state.before.card, taskId, revision, command }
  state.chosen = state.before.chosen
  delete state.before
  return true
}
const files = {
  materials: 'course-page',
  archive: 'course-page-archive',
  assignment: 'da',
  syllabus: 'syllabus',
} as const
function commandOf(input: Intent): VtopCommand {
  if ('command' in input) return input.command
  if (input.kind === 'leave' || input.kind === 'facility' || input.kind === 'nightslip')
    return input.kind
  return files[input.kind]
}

const flagsOf = (command: string) =>
  capabilities.find(item => item.command === command)?.params ?? []

const failures: Record<string, string> = {
  account_locked: 'vtop locked your account. unlock it on the portal before linking again.',
  invalid_credentials: 'vtop rejected your login. update it to continue.',
  login_failed: 'vtop didn’t accept your login. check it on the portal, then link again.',
  missing_credentials: 'link VTOP to continue',
  busy: 'another check is running. try again in a moment.',
  rate_limited: 'vtop is busy. try again in a few minutes.',
  timeout: 'vtop took too long.',
  not_enrolled: 'that course isn’t on your timetable this semester.',
  not_listed: 'vtop doesn’t list that course there.',
  not_found: 'nothing has been uploaded here yet.',
  cli_unavailable: 'the portal client is unavailable. try again later.',
  unsupported_command: 'this form is unavailable here. open vtop to complete it.',
  captcha_failed: 'the sign-in check failed. try again later.',
  recent_failure: 'vtop didn’t answer a moment ago. try again in about 3 minutes.',
  vtop_unavailable: 'vtop didn’t answer in time. try again in a few minutes.',
  file_save_failed: 'the file couldn’t be saved.',
}
function failure(kind = 'vtop_unavailable'): View {
  return {
    status: ['missing_credentials', 'invalid_credentials'].includes(kind) ? 'link' : 'error',
    errorKind: kind,
    message: failures[kind] ?? 'couldn’t finish this check.',
  }
}
const unknown: View = {
  status: 'unknown',
  message: 'couldn’t verify this request. check vtop before applying again.',
}
const fieldsOf = (card: TaskCard) =>
  Object.fromEntries((card.fields ?? []).map(f => [f.name, f.value]))

function isOver(choices: Choice[]) {
  const semester = choices.find(choice => choice.field === 'semester')
  const newest = Math.max(...(semester?.options ?? []).map(option => Number(option.id)))
  return !!semester && Number(semester.picked?.[0]) !== newest
}

function records(command: string, result: VtopProxyResult, earlier = false): View {
  const message = result.message?.startsWith('not refreshed') ? result.message : 'records ready'
  if (command === 'attendance') {
    const courses = normalizePart('attendance', result, new Date())?.courses
    if (!courses) return { status: 'error', message: 'couldn’t read attendance. try again later.' }
    const data = [
      ...(courses.length ? ['all courses together · ' + overallAttendance(courses)] : []),
      ...courses.map(({ title, faculty, attendance }) =>
        [
          title,
          faculty,
          earlier
            ? `${attendance!.attended}/${attendance!.total} hours (${attendance!.percent}%)`
            : attendanceAdvice(attendance!),
        ]
          .filter(Boolean)
          .join(' · ')
      ),
    ].join('\n')
    return {
      status: 'completed',
      message,
      data: data || 'no attendance listed yet',
      attendance: courses.flatMap(({ title, code, attendance }) =>
        attendance
          ? {
              title,
              code,
              rate: attendance.percent,
              counts: {
                attended: attendance.attended,
                total: attendance.total,
                hours: attendance.hoursPerSession,
                over: earlier,
              },
            }
          : []
      ),
    }
  }
  let data = result.data
  if (command === 'marks') {
    const courses = normalizePart('marks', result, new Date())?.courses
    if (courses)
      data =
        courses
          .map(c =>
            [
              c.title,
              ...c.marks.map(
                m => m.name + ' ' + (m.scored === null ? 'pending' : m.scored + '/' + m.max)
              ),
            ].join(' · ')
          )
          .join('\n') || 'no marks listed yet'
  } else if (command === 'grades' && result.tables?.length) {
    data =
      result.tables
        .flatMap(table =>
          table.rows.length ? [table.headers, ...table.rows].filter(row => row.length) : []
        )
        .map(row => row.join(' · '))
        .join('\n') || data
  }
  return {
    status: 'completed',
    message,
    data,
    structured_data: result.structured_data,
  }
}

async function theirCourses(userId: string) {
  const { courses } = await readCampus(userId)
  if (!courses.length) return []
  const [timetable] = await listVTOPSnapshots(userId, ['timetable'])
  const slots = timetableSections(timetable?.data)
  return courses.map(course => ({
    title: course.title,
    code: codeOf(course),
    faculty: course.faculty ?? undefined,
    slots: [...(slots.get(course.code) ?? [])],
  }))
}

async function notTheirs(ctx: Context, input: Intent) {
  if (!('kind' in input) || !('course' in input) || !input.course) return false
  if (input.semester || input.kind === 'archive') return false
  const courses = await theirCourses(ctx.userId)
  if (!courses.length) return false
  const found = await (ctx.choose ?? chooseRows)({
    userId: ctx.userId,
    list: 'the courses this student takes now',
    rows: courses.map(({ title, code }, i) => ({ id: String(i), label: title, description: code })),
    wanted: { message: ctx.request, course: input.course },
    signal: ctx.signal,
  })
  return found?.rows.length === 0
}

async function resolveRead(ctx: Context, state: State, run: Run, change?: string): Promise<View> {
  const { input, chosen } = state
  const command = commandOf(input)
  const flags: NonNullable<VtopRunRequest['flags']> = {}
  if ('semester' in input && input.semester && flagsOf(command).includes('semester'))
    flags.semester = 'list'
  const courses =
    'kind' in input || ('course' in input && input.course) ? await theirCourses(ctx.userId) : []
  const choices = (state.card.choices ?? []).filter(c => chosen[c.field])
  function apply(field: string, picked: Picked) {
    flags[field] = field === 'materials' ? picked.map(p => p.id).join(',') : Number(picked[0]!.id)
  }
  for (const [field, picked] of Object.entries(chosen)) {
    apply(field, picked)
    if (!choices.some(c => c.field === field)) choices.push(choiceOf(field, picked, {}))
  }

  for (let n = 0; n < 7; n++) {
    const download = !!(
      flags.materials ||
      flags.assignment ||
      (command === 'syllabus' && flags.course)
    )
    const result = await run({ command, flags, listing: !download, fresh: true })
    if (!result.success) return { ...failure(result.errorKind), choices }
    const step = result.step
    if (!step) {
      if (!result.files?.length)
        return 'kind' in input
          ? { ...failure('not_found'), choices }
          : { ...records(command, result, isOver(choices)), choices }
      try {
        const saved = await (ctx.saveFiles ?? keepFiles)(
          ctx.userId,
          result.files,
          ctx.progress ?? (() => {}),
          ctx.signal
        )
        return {
          status: 'completed',
          message: saved.length + (saved.length === 1 ? ' file' : ' files'),
          files: saved,
          choices,
        }
      } catch {
        ctx.signal?.throwIfAborted()
        return { ...failure('file_save_failed'), choices }
      }
    }
    const field = step.id
    const options = step.options ?? []
    if (!options.length) return { ...failure('not_found'), choices }
    if (
      'command' in input &&
      (command === 'facility' || (command === 'da' && field === 'assignment'))
    ) {
      return {
        status: 'completed',
        message: 'records ready',
        choices,
        data: options.map(o => [o.label, o.description].filter(Boolean).join(' · ')).join('\n'),
      }
    }
    const listed = 'semester' in input && input.semester === 'list'
    const found =
      change === field || chosen[field] || (field === 'semester' && listed)
        ? null
        : await (ctx.choose ?? chooseRows)({
            userId: ctx.userId,
            list: step.label,
            rows: options,
            several: step.multiple,
            wanted: {
              message: ctx.request,
              understood: input,
              picked: choices.map(({ field, label }) => ({ field, label })),
              today: indiaDay(new Date()),
              courses,
            },
            signal: ctx.signal,
          })
    if (field === 'course' && 'kind' in input && found?.rows.length === 0)
      return {
        ...failure('not_listed'),
        choices,
        data: options.map(option => option.label).join('\n'),
      }
    const picked = found?.sure && (step.multiple || found.rows.length === 1) ? found.rows : []
    if (!picked.length) {
      const index = choices.findIndex(choice => choice.field === field)
      if (index >= 0) for (const choice of choices.splice(index)) delete chosen[choice.field]
      return {
        status: 'select',
        field,
        options: [...new Set([...(found?.rows ?? []), ...options])],
        multiple: step.multiple,
        message: 'choose ' + step.label.toLowerCase(),
        choices,
      }
    }
    chosen[field] = picked
    apply(field, picked)
    choices.push(choiceOf(field, picked, { options, multiple: step.multiple }))
    const label = labelOf(picked)
    ctx.progress?.(
      (field === 'materials' ? 'downloading ' + label : 'opening ' + label)
        .replace(/[—–]/g, '·')
        .toLowerCase()
    )
  }
  return failure('timeout')
}

async function draft(state: State, run: Run, event?: StudentAction): Promise<View> {
  const { input, card } = state
  if (
    !('kind' in input) ||
    (input.kind !== 'leave' && input.kind !== 'nightslip' && input.kind !== 'facility')
  )
    return failure()
  const command = input.kind
  const values = fieldsOf(card)
  if (event?.action === 'review' || event?.action === 'update') {
    for (const field of card.fields ?? []) {
      const value = event.fields[field.name]
      if (
        value === undefined ||
        (field.options && value && !field.options.some(o => o.id === value))
      )
        return { status: 'form', fields: card.fields, message: 'check the choices and try again' }
      values[field.name] = value
    }
    const filled = card.fields?.map(field => ({ ...field, value: values[field.name] ?? '' }))
    const message = event.action === 'review' && filled && formError(filled)
    if (message) return { status: 'form', fields: filled, message, data: card.data }
  }
  const discover = (current: Record<string, string>) =>
    run({
      command,
      flags:
        command === 'nightslip'
          ? Object.fromEntries(Object.entries(current).filter(([, v]) => v))
          : {},
      listing: true,
      form: command !== 'facility',
      fresh: true,
    })
  let fields = card.fields
  let { data } = card
  if (command === 'facility' && fields && event) {
    fields = fields.map(f => ({ ...f, value: values[f.name]! }))
  } else {
    let result = await discover(values)
    if (!result.success) return failure(result.errorKind)
    fields = formFields(input, result, values)
    if (command === 'facility')
      data = facilities(result)
        .closed.map(o => [o.label, priced(o.description)].join(' · '))
        .join('\n')
    for (let n = 0; command === 'nightslip' && n < 4; n++) {
      const controls = fields.filter(f =>
        ['costCentreId', 'roomTypeId', 'buildingId', 'eventId', 'fromTime'].includes(f.name)
      )
      if (!controls.some(f => f.value && f.value !== values[f.name])) break
      for (const f of controls) values[f.name] = f.value
      result = await discover(values)
      if (!result.success) return failure(result.errorKind)
      fields = formFields(input, result, values)
    }
    if (
      fields.some(
        f =>
          ['leaveCode', 'facility', 'costCentreId', 'roomTypeId', 'eventId'].includes(f.name) &&
          !f.options?.length
      )
    )
      return failure('unsupported_command')
  }
  const title = command === 'nightslip' ? 'night slip' : command
  if (event?.action === 'review') {
    const error = formError(fields)
    const changed = fields.some(f => event.fields[f.name] !== f.value)
    if (!error && !changed)
      return { status: 'review', message: 'review your ' + title + ' request', fields, data }
    return { status: 'form', message: error ?? 'check the updated choices', fields, data }
  }
  return { status: 'form', message: title + ' request', fields, data }
}

async function checkRequest(state: State, run: Run, submit: boolean): Promise<View> {
  const { card } = state
  const command = commandOf(state.input)
  const fields = card.fields!
  const status = () => run({ command, listing: true, fresh: true })
  let refused = false
  if (submit) {
    const before = await status()
    if (!before.success)
      return {
        status: 'refused',
        message: 'couldn’t check existing requests. nothing was sent.',
        fields,
      }
    if (receipt(command, fields, before))
      return { status: 'refused', message: 'already listed on vtop. nothing new was sent.', fields }
    const flags: NonNullable<VtopRunRequest['flags']> = fieldsOf(card)
    if (command === 'facility') {
      const current = before.step?.options?.find(o => o.id === flags.facility)
      const previous = fields[0]?.options?.find(o => o.id === flags.facility)
      if (!current || !previous || identity(current) !== identity(previous))
        return { status: 'refused', message: 'facility details changed. nothing was sent.', fields }
      flags.confirm = true
    } else {
      const latest = await draft(state, run)
      if (
        !latest.fields ||
        latest.fields.length !== fields.length ||
        fields.some(f => {
          const current = latest.fields?.find(item => item.name === f.name)
          if (!current || current.value !== f.value) return true
          return (
            f.options?.find(o => o.id === f.value)?.label !==
            current.options?.find(o => o.id === current.value)?.label
          )
        })
      )
        return {
          status: 'refused',
          message: 'the form changed or couldn’t be checked. nothing was sent.',
          fields,
        }
      flags.apply = true
    }
    try {
      const result = await run({ command, flags, confirm: true, fresh: true })
      refused =
        result.errorKind === 'conflict' ||
        result.errorKind === 'invalid_input' ||
        result.status === 'needs_input'
      if (AUTH_REJECTED_ERROR_KINDS.has(result.errorKind ?? '')) return { ...unknown, fields }
    } catch {}
  }
  const after = await status()
  const proof = receipt(command, fields, after)
  if (proof)
    return { status: 'submitted', message: 'listed on vtop', fields, data: proof.join(' · ') }
  if (refused) return { status: 'refused', message: 'vtop did not accept this request', fields }
  return { ...unknown, fields }
}

async function loginIssue(userId: string) {
  const sync = await prisma.campusSync.findUnique({ where: { userId } })
  const reason = z.object({ login: z.string() }).safeParse(sync?.errors)
  return failure(sync?.pausedAt && reason.success ? reason.data.login : 'missing_credentials')
}

const gradeLifetime = (capabilities.find(c => c.command === 'grades')?.cacheTtlSeconds ?? 0) * 1000

async function recentGrades(userId: string, state: State): Promise<View | undefined> {
  const { input } = state
  if (!('command' in input) || input.command !== 'grades' || input.fresh) return
  const semester = state.chosen.semester?.[0]?.label ?? input.semester ?? 'current'
  if (semester === 'list') return
  const [hit] = await prisma.$queryRaw<{ state: unknown }[]>`
    SELECT t.state FROM vtop_tasks t
    JOIN vtop_credentials c ON c."userId"=t."userId" AND c.username=t.state->>'account'
    JOIN campus_syncs s ON s."userId"=t."userId" AND s."pausedAt" IS NULL
    WHERE t."userId"=${userId} AND t."updatedAt" > ${new Date(Date.now() - gradeLifetime)}
      AND t.state->'card'->>'status'='completed'
      AND t.state->'gradeTerms' @> ${JSON.stringify([semester.toLowerCase()])}::jsonb
    ORDER BY t."updatedAt" DESC LIMIT 1`
  if (!hit) return
  const saved = stored.parse(hit.state)
  if (state.account && state.account !== saved.account) return
  state.account = saved.account
  state.chosen = saved.chosen
  const { data, structured_data, choices } = saved.card
  return { status: 'completed', message: 'recent grades', data, structured_data, choices }
}

async function portal(ctx: Context, state: State, event?: StudentAction): Promise<View> {
  const { input, card, attempted } = state
  if (
    'command' in input &&
    !(['semester', 'category', 'course'] as const).some(
      name => input[name] && flagsOf(input.command).includes(name)
    )
  ) {
    const part = campusPart(input.command)
    if (part) {
      const { signal, progress } = ctx
      const result = await queryCampus(ctx.userId, part, { fresh: input.fresh, signal, progress })
      if (result.success) return records(input.command, result)
      return result.errorKind === 'missing_credentials'
        ? loginIssue(ctx.userId)
        : failure(result.errorKind)
    }
  }
  if (!event && (await notTheirs(ctx, input))) return failure('not_enrolled')
  const visit = async (login: Login): Promise<View> => {
    if (state.account && state.account !== login.credentials.username)
      return { status: 'cancelled', message: 'account changed. start a new request.' }
    state.account = login.credentials.username
    let rejected = false
    const run: Run = async body => {
      if (rejected) throw Error('paused')
      const result = await callTaskProxy(
        { ...body, ...login.credentials, sessionId: card.taskId },
        ctx.progress ?? (() => {}),
        ctx.signal
      )
      if (AUTH_REJECTED_ERROR_KINDS.has(result.errorKind ?? '')) {
        rejected = true
        await pauseLogin(login, result.errorKind)
      }
      return result
    }
    if (attempted) return checkRequest(state, run, event?.action === 'submit')
    if ('kind' in input && ['leave', 'nightslip', 'facility'].includes(input.kind))
      return draft(state, run, event)
    const view = await resolveRead(
      ctx,
      state,
      run,
      event?.action === 'change' ? event.field : undefined
    )
    if (
      'command' in input &&
      input.command === 'grades' &&
      view.status === 'completed' &&
      view.data
    ) {
      state.gradeTerms = [state.chosen.semester?.[0]?.label.toLowerCase() ?? 'current']
    }
    return view
  }
  delete state.gradeTerms
  const outcome = await whenFree(async () => {
    ctx.signal?.throwIfAborted()
    const saved = event?.action !== 'change' && (await recentGrades(ctx.userId, state))
    return saved || withCampusLogin(ctx.userId, visit)
  }, ctx.signal)
  if (typeof outcome !== 'string') return outcome
  if (attempted) return { ...unknown, fields: card.fields }
  return outcome === 'link' ? loginIssue(ctx.userId) : failure('busy')
}

export async function getTask(userId: string, id: string) {
  const row = await prisma.vtopTask.findFirst({
    where: { id, userId, expiresAt: { gt: new Date() } },
  })
  return row ? { state: stored.parse(row.state), updatedAt: row.updatedAt } : null
}

const closed = new Set<TaskCard['status']>(['cancelled', 'submitted', 'refused'])

const shown = ({ result }: { result?: unknown }) => {
  const card = taskCard.safeParse(result).data
  return card && !closed.has(card.status) ? card : undefined
}

export async function withCurrentCards<M extends { toolInvocations?: { result?: unknown }[] }>(
  userId: string,
  messages: M[]
): Promise<M[]> {
  const ids = messages.flatMap(
    message => message.toolInvocations?.flatMap(call => shown(call)?.taskId ?? []) ?? []
  )
  if (!ids.length) return messages
  const rows = await prisma.vtopTask.findMany({
    where: { id: { in: ids }, userId, expiresAt: { gt: new Date() } },
    select: { id: true, state: true },
  })
  const cards = new Map(rows.map(row => [row.id, stored.parse(row.state).card]))
  const current = (card: TaskCard): TaskCard => {
    const { taskId, revision, command, status } = card
    const kept = cards.get(taskId)
    if (kept) return kept.revision > revision ? kept : card
    if (status === 'completed') return card
    const message = 'this request expired. ask again.'
    return { taskId, revision, command, status: 'cancelled', message }
  }
  return messages.map(message => ({
    ...message,
    toolInvocations: message.toolInvocations?.map(call => {
      const card = shown(call)
      return card ? { ...call, result: current(card) } : call
    }),
  }))
}

export async function startTask(ctx: Context, input: Intent) {
  const taskId = nanoid(16)
  const state: State = {
    input,
    chosen: {},
    attempted: false,
    card: {
      taskId,
      revision: 0,
      command: commandOf(input),
      status: 'working',
      message: 'opening vtop',
    },
  }
  const userId = ctx.userId
  await prisma.vtopTask.deleteMany({ where: { userId, expiresAt: { lt: new Date() } } })
  await prisma.vtopTask.create({
    data: { id: taskId, userId, state, expiresAt: new Date(Date.now() + 60 * dayMs) },
  })
  return finish(ctx, state)
}

export async function changeTask(ctx: Context, id: string, revision: number, event: StudentAction) {
  const row = await getTask(ctx.userId, id)
  if (!row) return null
  const { state } = row
  const { card } = state
  if (card.revision !== revision || closed.has(card.status)) return card
  if (state.attempted && event.action !== 'resume') return card
  if (event.action === 'cancel' && card.status === 'completed') return card
  if ((event.action === 'select' || event.action === 'change') && card.status === 'completed')
    state.before = structuredClone({ card, chosen: state.chosen })
  if (event.action === 'submit') {
    if (card.status !== 'review' || !card.fields?.length || formError(card.fields)) return card
    if (Date.now() - row.updatedAt.getTime() > 10 * 60000) event = { action: 'edit' }
    else state.attempted = true
  } else if (event.action === 'review' || event.action === 'update') {
    if (card.status !== 'form' && card.status !== 'review') return card
  } else if (event.action === 'select') {
    const { ids, field = card.field } = event
    const earlier = card.choices ?? []
    const place = earlier.findIndex(choice => choice.field === field)
    const list = place >= 0 ? earlier[place] : card.status === 'select' ? card : undefined
    const picked = list?.options?.filter(o => ids.includes(o.id))
    if (!field || !picked || picked.length !== ids.length) return card
    if (!list?.multiple && picked.length !== 1) return card
    const kept = place >= 0 ? earlier.slice(0, place) : earlier
    for (const choice of earlier.slice(kept.length)) delete state.chosen[choice.field]
    state.chosen[field] = picked
    card.choices = [...kept, choiceOf(field, picked, list!)]
  } else if (event.action === 'change') {
    const keys = card.choices?.map(c => c.field) ?? []
    if (!keys.includes(event.field)) return card
    for (const key of keys.slice(keys.indexOf(event.field))) delete state.chosen[key]
  } else if (event.action === 'edit' && card.status !== 'review') return card
  if (card.status === 'checking' && Date.now() - row.updatedAt.getTime() < 150000) return card
  card.revision++
  const stopping = card.status === 'working'
  const unlinked = card.status === 'link'
  card.status = event.action === 'cancel' ? 'cancelled' : state.attempted ? 'checking' : 'working'
  card.message =
    card.status === 'checking'
      ? 'checking vtop'
      : card.status === 'cancelled'
        ? stopping
          ? 'stopped'
          : unlinked
            ? 'VTOP isn’t linked. you can link it in settings.'
            : 'cancelled'
        : 'opening vtop'
  if (event.action === 'cancel') takeBack(state)
  const claim = await prisma.vtopTask.updateMany({
    where: { id, userId: ctx.userId, revision },
    data: { state, revision: card.revision },
  })
  if (!claim.count) return (await getTask(ctx.userId, id))?.state.card ?? null
  if (event.action === 'cancel') return state.card
  return finish(ctx, state, event)
}

async function finish(ctx: Context, state: State, event?: StudentAction) {
  const { taskId, revision, command } = state.card
  let view: View
  try {
    ctx.signal?.throwIfAborted()
    view = await portal(ctx, state, event)
    ctx.signal?.throwIfAborted()
  } catch {
    view = state.attempted
      ? { ...unknown, fields: state.card.fields }
      : ctx.signal?.aborted
        ? { status: 'cancelled', message: 'stopped' }
        : failure()
  }
  state.card = { taskId, revision: revision + 1, command, ...view }
  if (view.status === 'completed') delete state.before
  else if (view.status === 'cancelled') takeBack(state)
  const saved = await prisma.vtopTask.updateMany({
    where: { id: taskId, userId: ctx.userId, revision },
    data: { state, revision: revision + 1 },
  })
  return saved.count ? state.card : ((await getTask(ctx.userId, taskId))?.state.card ?? state.card)
}
