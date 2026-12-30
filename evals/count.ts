import { readFileSync } from 'node:fs'
import { get_encoding } from 'tiktoken'
import { getCurrentVITContext } from '../lib/data/context-integration'
import { names, promptFor, specification, type Context, type Variant } from './baseline'
import { decisionPrompt, shared, taskPrompt, type tasks } from './prompts'

process.env.TZ = 'UTC'
const tokenizer = get_encoding('o200k_base')
const size = (text: string) => tokenizer.encode_ordinary(text).length
const row = (label: string, a: string, b: string) => console.log(`| ${label} | ${size(a)} | ${size(b)} |`)
const read = (path: string) => readFileSync(path, 'utf8')
function template(path: string, start = 'prompt: `') {
  const source = read(path).split(start)[1]?.split('`')[0]
  if (!source) throw Error(path)
  return source
}
function strings(path: string, start: string, separator = '\n') {
  const lines = read(path).split(start)[1]?.split('].join')[0]
  if (!lines) throw Error(path)
  return [...lines.matchAll(/^\s*['"](.*)['"],$/gm)].map(m => m[1]).join(separator)
}
function task(name: keyof typeof tasks, value: unknown) {
  const { instructions, prompt } = taskPrompt(name, value)
  return instructions + '\n' + prompt
}
function chat(arm: Variant, context: Context) {
  const { instructions, notes } = promptFor(arm, context)
  return [...instructions, ...notes].map(m => m.content).join('\n')
}

async function count() {
  const user = 'what is my attendance?'
  const command = 'attendance'
  const raw = { attendance: '81%' }
  const json = JSON.stringify(raw)
  const context = getCurrentVITContext()
  const chatDir = 'app/api/chat/lib/'
  console.log('| Prompt or schema | A | B |\n| --- | ---: | ---: |')
  row('Core', promptFor('A', {}).instructions[0]!.content, shared)
  for (const group of ['general', 'campus', 'memory', 'vtop', 'papers', 'web'] as const) {
    row(group, chat('A', { group }), chat('B', { group }))
  }
  for (const c of [{ guest: true }, { note: 'men’s veg mess' }]) {
    row(c.guest ? 'Guest' : 'General + one note', chat('A', c), chat('B', c))
  }
  row('Title', template(chatDir + 'chat-title.ts').replace('${userMessage}', user), task('title', { user }))
  const prefix = 'what is my'
  row('Autocomplete', strings('app/actions/autocomplete.ts', 'AUTOCOMPLETE_SYSTEM_PROMPT = [', ' ') + '\nPrefix to complete (do not repeat):\n' + prefix + '\nCompletion:', task('autocomplete', { prefix }))
  const answer = 'your attendance is 81%.'
  row('Follow-ups', template('lib/follow-up-generator.ts', 'const prompt = `')
    .replace('${contextPrompt}', `User asked: "${user}"\nAssistant replied: "${answer}"\n\n`)
    .replace('${currentVITInfo}', () => context), task('followUp', { user, answer, capabilities: ['attendance'] }))
  row('Portal parser', template(chatDir + 'vtop-parser.ts').replace('${userContext}', user).replace('${command}', command)
    .replace('${JSON.stringify(rawData)}', json).replace('${describeDownloadInfo(rawData)}', ''), task('parser', { command, raw, user }))
  for (const [path, start] of [['app/actions/hub.ts', 'const prompt = ['], ['app/api/hub/vtop/route.ts', 'prompt: [']] as const) {
    const parts = strings(path, start).split('\n')
    parts.splice(1, 0, 'Command: attendance')
    parts.splice(path.includes('actions') ? parts.length : parts.length - 1, 0, JSON.stringify(raw, null, 2))
    row(path, parts.join('\n'), task('hub', { command, raw }))
  }
  row('Placement', template('lib/scrapers/placement-scraper.ts').replace('${userContext}', '').replace('${rawData.year}', '2026-27')
    .replace('${JSON.stringify(rawData.data)}', '{}'), task('placement', { year: '2026-27', data: {} }))
  const request = 'choose calculus'
  const options = [{ id: '1', label: 'Calculus' }, { id: '2', label: 'Algebra' }]
  const before = {
    state: `The student's request: "${request}"`,
    questions: { pick: { type: 'choice', instructions: 'Which course is this request about? The request may also mention other details (people, modules, file types, dates); only the course matters here. Students often use informal abbreviations and nicknames.',
      criteria: { '1': 'Choose when the student is asking for Calculus.', '2': 'Choose when the student is asking for Algebra.', __no_clear_match__: 'Choose when the request does not clearly identify exactly one of the listed course options, fits several of them equally, or asks for a course that is not listed.' } } },
  }
  row('Decision, two options', JSON.stringify(before), JSON.stringify(decisionPrompt('course', request, options)))
  for (const name of names) {
    row(name, JSON.stringify(await specification(name, 'A')), JSON.stringify(await specification(name, 'B')))
  }
  tokenizer.free()
}
void count()
