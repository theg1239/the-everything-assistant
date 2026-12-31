import type { createCodePlugin } from '@streamdown/code'
import type { createMermaidPlugin as mermaidPlugin } from '@streamdown/mermaid'

const refuse = (): never => {
  throw new Error('code colouring and diagrams run in the browser only')
}

export const createMermaidPlugin: typeof mermaidPlugin = refuse
export const code: ReturnType<typeof createCodePlugin> = {
  name: 'shiki',
  type: 'code-highlighter',
  getThemes: refuse,
  getSupportedLanguages: refuse,
  supportsLanguage: refuse,
  highlight: refuse,
}
