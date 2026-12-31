import type { MetadataRoute } from 'next'
import { site } from '@/lib/link-preview'
import { coursePath, coursesWithPapers } from '@/lib/papers/course-page'

const pages = [
  '/',
  '/features',
  '/features/past-papers',
  '/features/mess-menu',
  '/features/vtop',
  '/features/vtop/attendance',
  '/features/vtop/calendar',
  '/features/vtop/grades',
  '/features/vtop/timetable',
  '/planner',
  '/updates',
  '/guidelines/privacy',
  '/guidelines/terms',
]

export default function sitemap(): MetadataRoute.Sitemap {
  return [...pages, ...coursesWithPapers.map(({ code }) => coursePath(code))].map(path => ({
    url: path === '/' ? site : site + path,
  }))
}
