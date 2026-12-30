declare module 'cloudflare:workers' {
  type UploadMetadata = Pick<
    import('../lib/upload-storage').ChatUpload,
    'httpMetadata' | 'customMetadata'
  >
  export const env: {
    HYPERDRIVE: { connectionString: string }
    PAPERS_HYPERDRIVE: { connectionString: string }
    VECTOR_HYPERDRIVE: { connectionString: string }
    ASSETS: { fetch(url: Request | string): Promise<Response> }
    UPLOADS: { put(key: string, body: ArrayBuffer, options: UploadMetadata): Promise<unknown> }
  }
}
