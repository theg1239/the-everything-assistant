import { site } from '@/lib/link-preview'

const lines = [
  '# the everything assistant',
  '',
  '> free AI assistant built by a student for VIT Vellore students to check VTOP, search past papers, read hostel mess menus and plan FFCS timetables.',
  '',
  `- [home](${site}): AI chat for VIT Vellore students covering VTOP, past papers, mess menus and campus questions`,
  `- [VIT student tools](${site}/features): overview of student tools for VIT Vellore`,
  `- [past papers](${site}/features/past-papers): search CAT 1, CAT 2, FAT and quiz question papers by course code or subject`,
  `- [mess menu](${site}/features/mess-menu): daily breakfast, lunch, snacks and dinner menus by hostel and mess type`,
  `- [VTOP in chat](${site}/features/vtop): ask in chat for VTOP attendance, marks, grades, timetable, assignments, exam dates and leave`,
  `- [attendance](${site}/features/vtop/attendance): calculate how many classes you can miss and stay at 75%`,
  `- [grades and CGPA](${site}/features/vtop/grades): semester GPA and CGPA calculator and VTOP grades`,
  `- [relative grading](${site}/features/vtop/relative-grading): work out the grade cut-offs from a class average and spread`,
  `- [timetable](${site}/features/vtop/timetable): VIT slot timetable viewer and VTOP class schedule`,
  `- [academic calendar](${site}/features/vtop/calendar): exam dates, holidays and working Saturdays`,
  `- [course planner](${site}/planner): pick FFCS courses and faculty to see every non-clashing timetable`,
  `- [guides](${site}/guides): grading, attendance, exams, FFCS, minors and honours, hostel rules, fees, placements, Riviera and clubs`,
  `- [updates](${site}/updates): recent updates and fixes in the everything assistant`,
  `- [privacy policy](${site}/guidelines/privacy): how accounts, chats and encrypted VTOP credentials are stored and deleted`,
  `- [terms of service](${site}/guidelines/terms): terms for using the everything assistant`,
  '',
]

const body = lines.join('\n')

export function GET() {
  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  })
}
