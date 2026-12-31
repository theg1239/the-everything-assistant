export const MESS_SLUGS = ['veg', 'non-veg', 'special'] as const
export type MessSlug = (typeof MESS_SLUGS)[number]
export type MessKey = 'veg' | 'nonveg' | 'special'
export type HostelKey = 'mens' | 'ladies'

export const HOSTELS: readonly { key: HostelKey; name: string }[] = [
  { key: 'mens', name: 'men’s hostel' },
  { key: 'ladies', name: 'ladies hostel' },
]

export const MEAL_ORDER = ['breakfast', 'lunch', 'snacks', 'dinner'] as const

export type MessInfo = {
  slug: MessSlug
  key: MessKey
  name: string
  title: string
  description: string
  heading: string
  note: string
}

export const MESSES: Record<MessSlug, MessInfo> = {
  veg: {
    slug: 'veg',
    key: 'veg',
    name: 'veg mess',
    title: 'veg mess menu for VIT Vellore',
    description:
      'today’s veg mess menu at VIT Vellore and the rest of the week: breakfast, lunch, snacks and dinner in the men’s and ladies hostels.',
    heading: 'veg mess menu',
    note: 'today and the rest of the week at VIT Vellore, for the men’s and ladies hostels.',
  },
  'non-veg': {
    slug: 'non-veg',
    key: 'nonveg',
    name: 'non-veg mess',
    title: 'non-veg mess menu for VIT Vellore',
    description:
      'today’s non-veg mess menu at VIT Vellore and the rest of the week: breakfast, lunch, snacks and dinner in the men’s and ladies hostels.',
    heading: 'non-veg mess menu',
    note: 'today and the rest of the week at VIT Vellore, for the men’s and ladies hostels.',
  },
  special: {
    slug: 'special',
    key: 'special',
    name: 'special mess',
    title: 'special mess menu for VIT Vellore',
    description:
      'today’s special mess menu at VIT Vellore and the rest of the week: breakfast, lunch, snacks and dinner in the men’s and ladies hostels.',
    heading: 'special mess menu',
    note: 'today and the rest of the week at VIT Vellore, for the men’s and ladies hostels.',
  },
}

export function getMessBySlug(slug: string): MessInfo | undefined {
  return Object.hasOwn(MESSES, slug) ? MESSES[slug as MessSlug] : undefined
}
