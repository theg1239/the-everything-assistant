import { COURSE_MAP, type CourseCatalogEntry } from '../course-map'

function words(text: string) {
  return (
    ' ' +
    text
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9+#]+/g, ' ')
      .trim() +
    ' '
  )
}

export function publicCourses(request: string) {
  const text = words(request.replace(/\b([a-z]{3,5})\s+(\d{3,4}[a-z]?)\b/gi, '$1$2'))
  const codes: CourseCatalogEntry[] = []
  const titles: CourseCatalogEntry[] = []
  for (const [code, name] of Object.entries(COURSE_MAP)) {
    if (text.includes(words(code))) codes.push({ code, name })
    else if (text.includes(words(name))) titles.push({ code, name })
  }
  return [
    ...codes,
    ...titles.filter(entry => !codes.some(c => words(c.name) === words(entry.name))),
  ]
}
