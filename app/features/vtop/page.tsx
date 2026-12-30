import type { Metadata } from 'next'
import { FeaturePage } from '@/components/public/feature-page'
import { Attendance } from '@/components/artifacts/attendance'

export const metadata: Metadata = {
  title: 'VTOP',
  description: 'Check VTOP attendance, marks, grades, timetable, and exam dates through chat.',
  openGraph: {
    title: 'VTOP | the everything assistant',
    description: 'Check VTOP attendance, marks, grades, timetable, and exam dates through chat.',
    url: 'https://www.everything-assistant.com/features/vtop',
  },
  alternates: {
    canonical: 'https://www.everything-assistant.com/features/vtop',
  },
}

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'VTOP',
  applicationCategory: 'EducationalApplication',
  operatingSystem: 'Web',
  description: 'Check VTOP attendance, marks, grades, timetable, and exam dates through chat.',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
  featureList: ['Attendance', 'Marks', 'Grades', 'Timetable', 'Academic calendar'],
}

const courses = [
  { title: 'Computer Networks', code: 'BCSE308L', rate: 84.4, counts: { attended: 27, total: 32 } },
  { title: 'Operating Systems', code: 'BCSE303L', rate: 93.1, counts: { attended: 27, total: 29 } },
  {
    title: 'Probability and Statistics',
    code: 'BMAT202L',
    rate: 76.5,
    counts: { attended: 26, total: 34 },
  },
]

export default function VTOPPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <FeaturePage
        title="vtop, but you just ask"
        note="your password is encrypted on our server. unlink any time in settings."
        questions={[
          'show my timetable',
          'what is my cgpa',
          'any assignments due',
          'apply for leave',
        ]}
      >
        <p className="ml-auto w-fit rounded-[20px] bg-secondary px-4 py-2.5">
          can i skip networks tomorrow?
        </p>
        <p className="my-6 text-[1.0625rem] leading-relaxed">
          yes. you’re at 84.4%, and you can miss four more and stay on 75%.
        </p>
        <div className="rounded-[20px] bg-popover py-1 shadow-lift">
          <Attendance courses={courses} />
        </div>
      </FeaturePage>
    </>
  )
}
