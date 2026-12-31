import { linkPreview } from '@/lib/link-preview'
import { FeaturePage } from '@/components/public/feature-page'
import { Attendance } from '@/components/artifacts/attendance'

export const metadata = linkPreview('vtop', {
  title: 'VTOP in chat for VIT students',
  description:
    'ask the AI chatbot about your VIT Vellore VTOP attendance, marks, grades, timetable, assignments, exam dates and leave.',
  path: '/features/vtop',
})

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
    <FeaturePage
      path="/features/vtop"
      title="VTOP, but you just ask"
      note="your password is encrypted on our server. unlink any time in settings."
      questions={['show my timetable', 'what is my CGPA', 'any assignments due', 'apply for leave']}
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
  )
}
