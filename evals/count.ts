import { get_encoding } from 'tiktoken'
import { names, promptFor, specification } from './baseline'
import { taskPrompt, tasks } from '../lib/prompts'

async function count() {
  const tokenizer = get_encoding('o200k_base')
  const size = (value: unknown) => tokenizer.encode_ordinary(JSON.stringify(value)).length
  for (const context of [{}, { guest: true }, { note: 'men’s veg mess' }]) {
    console.log('chat', context, size(promptFor(context)))
  }
  for (const key of Object.keys(tasks) as (keyof typeof tasks)[]) {
    console.log(key, size(taskPrompt(key, {})))
  }
  for (const name of names) console.log(name, size(await specification(name)))
  tokenizer.free()
}
void count()
