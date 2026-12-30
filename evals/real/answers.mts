import { generateText } from 'ai'
import { parseAnswer, type Block } from '../../lib/answers/parse'
import { chatInstructions } from '../../lib/prompts'
import { modelRegistry } from '../../lib/model-registry'

// pnpm exec tsx evals/real/answers.mts --live
const cases: [string, string][] = [
  [
    'I attended 29 out of 37. Let me slide from 0 to 6 missed classes and see my new percentage.',
    'Slider Value',
  ],
  [
    'Make a calculator where I enter any number of pages and see the hours needed at 12 pages per hour.',
    'NumberField Value',
  ],
  [
    'Let me switch between 15 and 30 minutes per session to see my total for 8 sessions.',
    'Choice Value',
  ],
  [
    'Give me a three question multiple choice quiz on SQL joins with feedback after each answer.',
    'Quiz',
  ],
  ['Make a packing list for a lab practical that I can tick off.', 'Checklist'],
  ['Show my scores for maths 72, physics 88, and chemistry 65 as a bar chart.', 'Chart'],
  ['Plan 9am to noon in half hour blocks for revising stacks and queues. Show times.', 'Schedule'],
  [
    'Compare plan A at 120 per week with plan B at 165 per week. Show four week totals side by side.',
    'Columns|Chart',
  ],
  ['Walk me through binary search on [1,3,4,6,8] for 6 with steps I can expand.', 'Steps'],
  ['hey', ''],
  ['Define a stack in one sentence.', ''],
  ['What is 29 divided by 37 as a percentage? Just the number.', ''],
  ['Why is binary search fast? Keep it short.', ''],
  ['Show a JSX slider example in a code block only.', ''],
  ['Write two sentences asking my tutor for an extension.', ''],
  ['Give me a plain text list of three sorting algorithms, no interactive elements.', ''],
]

function grade(text: string, want: string) {
  const { blocks } = parseAnswer(text)
  const parts = blocks.filter(block => block.kind === 'part')
  const invalid = (b: Block): boolean =>
    b.kind === 'literal' || (b.kind === 'part' && b.children.some(invalid))
  const tags = parts.map(p => p.tag).join(' ')
  const ok =
    !!text.trim() &&
    !blocks.some(invalid) &&
    parts.length <= 2 &&
    want.split('|').includes(tags) &&
    parts.every(p => p.tag !== 'Columns' || [2, 3].includes(p.children.length))
  return { tags, ok }
}

if (process.argv.includes('--live')) {
  const { createOpenAI } = await import('@ai-sdk/openai')
  const model = createOpenAI()(modelRegistry.chat.modelId)
  for (const [q, want] of cases) {
    const { text } = await generateText({
      model,
      instructions: chatInstructions({ guest: true }, new Date()),
      prompt: q,
      providerOptions: {
        openai: { store: false, reasoningEffort: modelRegistry.chat.reasoningEffort },
      },
      maxOutputTokens: 1800,
    })
    const { tags, ok } = grade(text, want)
    if (!ok) process.exitCode = 1
    console.log({ q, want, tags, ok, text })
  }
} else {
  console.log(cases.length, 'cases. Add --live to run the model.')
}
