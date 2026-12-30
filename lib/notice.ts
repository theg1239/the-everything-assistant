export const NOTICE_COOKIE = 'noticeSeen'

export function noticeId(text: string) {
  let hash = 0
  for (const letter of text) hash = (Math.imul(hash, 31) + letter.codePointAt(0)!) >>> 0
  return hash.toString(36)
}
