declare module 'cloudflare:workers' {
  export const env: { ASSETS: { fetch(url: string): Promise<Response> } }
}
