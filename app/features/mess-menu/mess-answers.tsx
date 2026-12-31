import Link from 'next/link'
import type { Answer } from '@/components/public/answers'
import { MESSES, MESS_SLUGS, type MessSlug } from './messes'

export function messAnswers(current?: MessSlug): Answer[] {
  const others = MESS_SLUGS.filter(slug => slug !== current)
  return [
    [
      current ? 'what about the other messes?' : 'where is the whole week of one mess?',
      <>
        see the{' '}
        {others.map((slug, i) => (
          <span key={slug}>
            {i > 0 && (i === others.length - 1 ? ' and ' : ', ')}
            <Link href={`/features/mess-menu/${slug}`}>{MESSES[slug].heading}</Link>
          </span>
        ))}
        .
      </>,
    ],
    [
      'how do students choose a mess?',
      'first years choose it with the hostel room, online and first come first served, once tuition is paid. which mess belongs to which block is not published, so ask the hostel office if a block matters to you.',
    ],
    [
      'can i change my mess during the semester?',
      'yes, once a month. a costlier mess costs the full difference in the fall semester and half of it in the winter semester. moving to a cheaper one gives no refund.',
    ],
  ]
}
