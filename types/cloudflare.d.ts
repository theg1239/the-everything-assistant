declare module 'cloudflare:workers' {
  type UploadMetadata = Pick<import('../lib/upload-storage').ChatUpload, 'httpMetadata' | 'customMetadata'>
  export const env: {
    ASSETS: { fetch(url: string): Promise<Response> }
    UPLOADS: { put(key: string, body: ArrayBuffer, options: UploadMetadata): Promise<unknown> }
  }
}
