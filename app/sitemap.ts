import type { MetadataRoute } from 'next'
import { COURSE_MAP } from '@/lib/course-map'
import { SUBJECTS } from './features/past-papers/subjects'

const BASE_URL = 'https://www.everything-assistant.com'

const featurePages = [
  { url: '/features', changeFrequency: 'weekly' as const, priority: 0.95 },

  { url: '/features/vtop', changeFrequency: 'weekly' as const, priority: 0.9 },
  { url: '/features/vtop/attendance', changeFrequency: 'weekly' as const, priority: 0.8 },
  { url: '/features/vtop/timetable', changeFrequency: 'weekly' as const, priority: 0.8 },
  { url: '/features/vtop/grades', changeFrequency: 'weekly' as const, priority: 0.8 },
  { url: '/features/vtop/calendar', changeFrequency: 'weekly' as const, priority: 0.8 },

  { url: '/features/past-papers', changeFrequency: 'daily' as const, priority: 0.9 },
  { url: '/planner', changeFrequency: 'weekly' as const, priority: 0.9 },

  { url: '/features/mess-menu', changeFrequency: 'daily' as const, priority: 0.8 },
]

export default function sitemap(): MetadataRoute.Sitemap {
  const currentDate = new Date()

  // Main pages
  const mainPages: MetadataRoute.Sitemap = [
    {
      url: BASE_URL,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${BASE_URL}/login`,
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/updates`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.6,
    },
    {
      url: `${BASE_URL}/guidelines/terms`,
      lastModified: currentDate,
      changeFrequency: 'yearly',
      priority: 0.4,
    },
    {
      url: `${BASE_URL}/guidelines/privacy`,
      lastModified: currentDate,
      changeFrequency: 'yearly',
      priority: 0.4,
    },
  ]

  // Feature pages
  const featureSitemap: MetadataRoute.Sitemap = featurePages.map(page => ({
    url: `${BASE_URL}${page.url}`,
    lastModified: currentDate,
    changeFrequency: page.changeFrequency,
    priority: page.priority,
  }))

  // Subject-based paper pages (topic slugs)
  const subjectPaperPages: MetadataRoute.Sitemap = Object.keys(SUBJECTS).map(subject => ({
    url: `${BASE_URL}/features/past-papers/subject/${subject}`,
    lastModified: currentDate,
    changeFrequency: 'weekly' as const,
    priority: 0.7,
  }))

  // All course codes from COURSE_MAP for comprehensive SEO
  // Generates URLs like /features/past-papers/course/bcse202l
  const courseCodePages: MetadataRoute.Sitemap = Object.keys(COURSE_MAP).map(code => ({
    url: `${BASE_URL}/features/past-papers/course/${code.toLowerCase()}`,
    lastModified: currentDate,
    changeFrequency: 'weekly' as const,
    priority: 0.6,
  }))

  return [...mainPages, ...featureSitemap, ...subjectPaperPages, ...courseCodePages]
}
