import type { Metadata } from 'next'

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
  backlogs: { stop: 'gate', title: 'backlogs' },
  exams: { stop: 'library', title: 'exams' },
  ffcs: { stop: 'room', title: 'ffcs' },
  minors: { stop: 'tower', title: 'minors' },
  hostel: { stop: 'mess', title: 'hostel rules' },
  clubs: { stop: 'road', title: 'clubs' },
  fees: { stop: 'gate', title: 'fees' },
  'hostel-fees': { stop: 'mess', title: 'hostel fees' },
  placements: { stop: 'tower', title: 'placements' },
  riviera: { stop: 'road', title: 'riviera 2027' },
} as const

export const invitation = {
  title: 'listen together',
  description: 'join the room and hear the same song at the same time.',
}

export const site = 'https://www.everything-assistant.com'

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
      locale: 'en_IN',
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
