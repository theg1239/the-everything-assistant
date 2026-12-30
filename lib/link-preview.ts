import type { Metadata } from 'next'

/** One picture for each kind of link. Run scripts/link-previews.mts after changing a line. */
export const previews = {
  home: { stop: 'tower', title: 'the everything assistant' },
  papers: { stop: 'library', title: 'past papers' },
  mess: { stop: 'mess', title: 'mess menu' },
  vtop: { stop: 'gate', title: 'vtop' },
  attendance: { stop: 'block', title: 'attendance' },
  grades: { stop: 'gate', title: 'grades' },
  timetable: { stop: 'room', title: 'timetable' },
  planner: { stop: 'room', title: 'course planner' },
  calendar: { stop: 'road', title: 'calendar' },
  chat: { stop: 'block', title: 'shared chat' },
  listen: { stop: 'room', title: 'listen together' },
} as const

export const invitation = {
  title: 'listen together',
  description: 'join the room and hear the same song at the same time.',
}

const site = 'https://www.everything-assistant.com'

/** What search results and chat apps show for a page. Without a `path` the page has no public address. */
export function linkPreview(
  picture: keyof typeof previews,
  { title, description, path }: { title: string; description: string; path?: string }
): Metadata {
  const url = path === undefined ? undefined : site + path
  const images = [
    { url: `/previews/${picture}.png?v=2`, width: 1200, height: 630, alt: previews[picture].title },
  ]
  return {
    title,
    description,
    alternates: url ? { canonical: url } : undefined,
    openGraph: {
      title,
      description,
      url,
      images,
      siteName: 'the everything assistant',
      locale: 'en_US',
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images,
      creator: '@everythingasst',
    },
  }
}
