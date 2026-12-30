declare module 'cloudflare:workers' {
  export const exports: { AccessState: import('../lib/access-state').AccessStore }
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
    UPLOADS: { put(key: string, body: ArrayBuffer, options: UploadMetadata): Promise<unknown> }
  }
}
