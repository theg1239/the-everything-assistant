import { isRecord } from './json'

export const withSmallFiles = (body: string) => {
  const request: unknown = JSON.parse(body)
  if (!isRecord(request) || !Array.isArray(request.input)) return body
  for (const item of request.input) {
    if (!isRecord(item) || !Array.isArray(item.output)) continue
    for (const part of item.output)
      if (isRecord(part) && part.type === 'input_file') part.detail = 'low'
  }
  return JSON.stringify(request)
}

export const smallerFiles: typeof fetch = (input, init) =>
  fetch(
    input,
    typeof init?.body === 'string' && init.body.includes('"input_file"')
      ? { ...init, body: withSmallFiles(init.body) }
      : init
  )
