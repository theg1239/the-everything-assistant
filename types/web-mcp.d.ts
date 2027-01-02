type WebMcpExecute = (input: object, options?: { signal?: AbortSignal }) => Promise<string>

type ToolManager = {
  registerTool(tool: {
    name: string
    naturalLanguageProperties: {
      title: string
      description: string
      inputSchema: object
      outputSchema: object
      annotations: {
        effectHint: 'none'
        outputTrustHint: 'trusted' | 'untrusted'
        audienceHint: 'user'
      }
    }
    execute: WebMcpExecute
    signal: AbortSignal
  }): Promise<void>
  waitForToolsUntil?(ready: Promise<unknown>): void
}

type ModelContext = {
  registerTool(
    tool: {
      name: string
      title: string
      description: string
      inputSchema: object
      annotations: { readOnlyHint: true; untrustedContentHint: boolean }
      execute: WebMcpExecute
    },
    options: { signal: AbortSignal }
  ): Promise<void>
  waitForToolsUntil?(ready: Promise<unknown>): void
}

interface Window {
  toolManager?: ToolManager
}
interface Document {
  modelContext?: ModelContext
}
