import type { MetadataRoute } from 'next'
import { GUIDES } from '@/lib/guides'
import { site } from '@/lib/link-preview'
import { coursePath, listedCourses } from '@/lib/papers/course-page'
import { MESS_SLUGS } from './features/mess-menu/messes'

const pages = [
  '/',
  '/features',
  '/features/past-papers',
  '/features/mess-menu',
  ...MESS_SLUGS.map(slug => '/features/mess-menu/' + slug),
  '/features/vtop',
  '/features/vtop/attendance',
  '/features/vtop/calendar',
  '/features/vtop/grades',
  '/features/vtop/relative-grading',
  '/features/vtop/timetable',
  '/planner',
  '/guides',
  '/updates',
  '/guidelines/privacy',
  '/guidelines/terms',
]

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...pages.map(path => ({ url: path === '/' ? site : site + path })),
    ...listedCourses.map(({ code, added }) => ({
      url: site + coursePath(code),
      lastModified: added,
    })),
    ...GUIDES.map(({ slug, checked }) => ({
      url: `${site}/guides/${slug}`,
      lastModified: checked,
    })),
  ]
}
