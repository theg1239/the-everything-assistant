declare module 'cloudflare:workers' {
  export abstract class WorkflowEntrypoint {
    abstract run(
      event: { payload: import('../lib/dream/schedule').Night },
      step: import('../lib/dream/night').Steps
    ): Promise<void>
  }
  export const exports: {
    AccessState: import('../lib/access-state').AccessStore
    Overnight: { createBatch(batch: import('../lib/dream/schedule').Batch): Promise<unknown> }
  }
  export class DurableObject {
    protected ctx: {
      storage: {
        kv: {
          get<T>(key: string): T | undefined
          put<T>(key: string, value: T): void
        }
        setAlarm(time: number): Promise<void>
        deleteAll(): Promise<void>
      }
    }
  }
  type UploadMetadata = Pick<
    import('../lib/upload-storage').ChatUpload,
    'httpMetadata' | 'customMetadata'
  >
  export const env: {
    HYPERDRIVE: { connectionString: string }
    PAPERS_HYPERDRIVE: { connectionString: string }
    VECTOR_HYPERDRIVE: { connectionString: string }
    PUBLIC_LOOKUPS: { limit(input: { key: string }): Promise<{ success: boolean }> }
    ASSETS: { fetch(url: Request | string): Promise<Response> }
    EMAIL?: import('../lib/email/send').EmailBinding
    UPLOADS: {
      put(key: string, body: Blob, options: UploadMetadata): Promise<unknown>
      get(key: string): Promise<{
        body: ReadableStream
        httpMetadata?: Partial<UploadMetadata['httpMetadata']>
      } | null>
      delete(keys: string | string[]): Promise<void>
      list(options: { prefix: string }): Promise<{ objects: { key: string }[]; truncated: boolean }>
    }
  }
}
