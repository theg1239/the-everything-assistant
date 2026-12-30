declare module 'cloudflare:workers' {
  export abstract class WorkflowEntrypoint {
    abstract run(
      event: { payload: import('../lib/dream/schedule').Night },
      step: import('../lib/dream/night').Steps
    ): Promise<void>
  }
  export const exports: {
    AccessState: import('../lib/access-state').AccessStore
    ListeningRoom?: {
      getByName(name: string): import('../lib/listen/rooms').RoomClient & {
        fetch(request: Request): Promise<Response>
      }
    }
    Overnight: { createBatch(batch: import('../lib/dream/schedule').Batch): Promise<unknown> }
  }
  export interface RoomSocket extends WebSocket {
    serializeAttachment(value: unknown): void
    deserializeAttachment<T>(): T | null
  }
  export class DurableObject {
    constructor(ctx: DurableObject['ctx'], env: unknown)
    protected ctx: {
      acceptWebSocket(socket: RoomSocket): void
      getWebSockets(): RoomSocket[]
      setWebSocketAutoResponse(pair: WebSocketRequestResponsePair): void
      storage: {
        kv: {
          get<T>(key: string): T | undefined
          put<T>(key: string, value: T): void
          delete(key: string): boolean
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

declare class WebSocketRequestResponsePair {
  constructor(request: string, response: string)
}
declare class WebSocketPair {
  0: WebSocket
  1: import('cloudflare:workers').RoomSocket
}
interface ResponseInit {
  webSocket?: WebSocket
}
