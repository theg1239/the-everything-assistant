import type { Place } from '@/components/public/scene'
import type { previews } from './link-preview'

export type GuidePicture = keyof typeof previews

export interface GuideLink {
  label: string
  href: string
}

export interface GuideTextRun {
  text: string
  href?: string
}

export type GuideBlock =
  | { type: 'paragraph'; content: string | readonly GuideTextRun[] }
  | { type: 'list'; ordered?: boolean; items: readonly (string | readonly GuideTextRun[])[] }
  | {
      type: 'table'
      headers: readonly string[]
      rows: readonly (readonly string[])[]
    }
  | { type: 'terms'; items: readonly (readonly [term: string, text: string])[] }
  | { type: 'points'; items: readonly (readonly [grade: string, points: number])[] }
  | { type: 'curve' }
  | { type: 'split'; parts: readonly (readonly [name: string, share: number, note: string])[] }
  | {
      type: 'bars'
      rows: readonly (readonly [label: string, value: number, of: number, note: string])[]
    }
  | {
      type: 'evening'
      rows: readonly (readonly [label: string, text: string, from: number, to: number])[]
    }
  | { type: 'days'; month: string; days: readonly (readonly [weekday: string, date: number])[] }

export interface GuideSection {
  id: string
  heading: string
  blocks: readonly GuideBlock[]
}

export const GUIDE_TOPICS = {
  rules: 'marks, exams and courses',
  hostels: 'fees and hostels',
  campus: 'placements and campus life',
} as const

export interface Guide {
  slug: string
  topic: keyof typeof GUIDE_TOPICS
  title: string
  h1: string
  summary: string
  description: string
  checked: string
  picture: GuidePicture
  at: Place
  card: string
  facts: readonly (readonly [figure: string, label: string])[]
  about: string
  questions: readonly string[]
  sections: readonly GuideSection[]
  source: readonly GuideTextRun[]
  tools: readonly GuideLink[]
  related: readonly string[]
}

const REGULATIONS_V5_URL =
  'https://vit.ac.in/sites/default/files/academic/FFCS-Academic-Regulations-5.0.pdf'
const REGULATIONS_V4_URL = 'https://vit.ac.in/sites/default/files/academic/Academic-Regulations.pdf'
const HOSTELS_URL = 'https://vit.ac.in/campuslife/hostels'

const ACADEMIC_SOURCE: readonly GuideTextRun[] = [
  { text: 'rules come from the ' },
  { text: 'FFCS academic regulations version 5.0', href: REGULATIONS_V5_URL },
  { text: ' (for students who joined in 2025-26 or later) and ' },
  { text: 'version 4.0', href: REGULATIONS_V4_URL },
  {
    text: ' (from 2021-22). students who joined before 2025-26 should confirm version differences with their proctor.',
  },
]

export const GUIDES_INDEX_META = {
  title: 'VIT student guides',
  h1: 'VIT student guides',
  description:
    'short guides to VIT grading, attendance, exams, backlogs, FFCS, minor and honours degrees, hostel rules, fees, placements, Riviera and campus clubs.',
} as const

export const GUIDES: readonly Guide[] = [
  {
    slug: 'grading',
    topic: 'rules',
    title: 'VIT grading system and relative grading',
    h1: 'VIT grading system',
    summary: 'grade points from S to F, N1 to N4 codes, relative and fixed ranges, and CGPA.',
    description:
      'how VIT relative and fixed grading work, grade points from S to F, what N1 to N4 mean, passing marks and how CGPA is calculated.',
    checked: '2026-12-31',
    picture: 'grades',
    at: 'smv',
    card: 'S to F, N codes and CGPA',
    about: 'the grading system',
    facts: [
      ['10', 'points for an S'],
      ['5', 'points for an E, the lowest pass'],
      ['40%', 'needed in the theory FAT'],
      ['CGPA × 10', 'is your percentage'],
    ],
    questions: ['what do i need in FAT for an A', 'what is a good class mean'],
    sections: [
      {
        id: 'grade-points',
        heading: 'what are the grade points at VIT?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'passing grades run from S (10 points) down to E (5 points). F and N carry 0 points and count as backlogs. W, U and P do not affect GPA, and W is not a backlog.',
          },
          {
            type: 'points',
            items: [
              ['S', 10],
              ['A', 9],
              ['B', 8],
              ['C', 7],
              ['D', 6],
              ['E', 5],
            ],
          },
          {
            type: 'terms',
            items: [
              ['F', '0 points. failed, without the marks needed to pass'],
              ['N', '0 points. incomplete, must be cleared'],
              ['W', 'withdrawn, no points'],
              ['U', 'completed audit, no points'],
              ['P', 'passed a pass/fail course, no points'],
            ],
          },
        ],
      },
      {
        id: 'n-grade',
        heading: 'what is an N grade in VIT?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'an N grade means the course is incomplete. it is not an audit and must be cleared.',
          },
          {
            type: 'terms',
            items: [
              ['N1', 'the theory or lab part was not cleared.'],
              ['N2', 'debarred from FAT for attendance.'],
              ['N3', 'absent in FAT.'],
              ['N4', 'malpractice or indiscipline.'],
            ],
          },
        ],
      },
      {
        id: 'relative-grading',
        heading: 'how do marks become grades?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'theory classes with more than 10 students use relative grading, where one class is one course, slot and teacher. your total out of 100 is rounded up to the next whole number first, then graded using the class mean (m) and standard deviation (sd). the grade limits are rounded to the nearest whole number.',
          },
          { type: 'curve' },
          {
            type: 'table',
            headers: ['grade', 'relative range'],
            rows: [
              ['S', 'm + 1.5 sd or more, and at least 90'],
              ['A', 'm + 0.5 sd to m + 1.5 sd'],
              ['B', 'm - 0.5 sd to m + 0.5 sd'],
              ['C', 'm - 1 sd to m - 0.5 sd'],
              ['D', 'm - 1.5 sd to m - 1 sd'],
              ['E', 'm - 2 sd to m - 1.5 sd'],
            ],
          },
          {
            type: 'paragraph',
            content:
              'if nobody reaches S by the formula, the top 5% of the class or 3 students, whichever is more, get S; under version 5.0 they also need 80 or more. a grade cannot be promised from marks alone without the class mean and spread.',
          },
          {
            type: 'paragraph',
            content:
              'labs, soft skills, projects and classes of 10 or fewer use fixed marks: S from 90, A from 80, B from 70, C from 60, D from 55, E from 50, and F below 50.',
          },
        ],
      },
      {
        id: 'passing-marks',
        heading: 'what is needed to pass a course?',
        blocks: [
          {
            type: 'list',
            items: [
              'at least 40% in the theory FAT (40 out of 100).',
              'at least 50% in the lab or project part, if there is one.',
              'at least 50 out of 100 overall for courses with a lab or project; a theory-only course uses the relative pass mark, which is never above 50.',
              'there is no minimum for CATs or other internal marks.',
            ],
          },
        ],
      },
      {
        id: 'gpa-cgpa',
        heading: 'how are GPA and CGPA calculated?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'GPA is the sum of grade points times credits, divided by credits registered that semester. CGPA uses all semesters, and both are rounded up to two decimals. F and N count as 0 until cleared, and a repeated course counts once. percentage equals CGPA times 10.',
          },
          {
            type: 'paragraph',
            content:
              'neither version 4.0 nor 5.0 sets a separate minimum CGPA for the degree; all required courses and credits must be passed. university rank goes by CGPA, and version 5.0 counts only students who passed every course on the first attempt.',
          },
        ],
      },
    ],
    source: ACADEMIC_SOURCE,
    tools: [
      { label: 'GPA and CGPA calculator', href: '/features/vtop/grades' },
      { label: 'relative grading calculator', href: '/features/vtop/relative-grading' },
    ],
    related: ['exams', 'backlogs', 'minor-and-honours'],
  },
  {
    slug: 'backlogs',
    topic: 'rules',
    title: 'clearing F and N backlogs at VIT',
    h1: 'VIT backlogs and re-FAT',
    summary:
      'make-up exams, weekend and summer semesters, arrear exams, re-FAT and grade improvement.',
    description:
      'how to clear F and N grades at VIT through make-up exams, weekend and summer semesters, arrear exams, re-FAT and grade improvement.',
    checked: '2026-12-31',
    picture: 'backlogs',
    at: 'prp',
    card: 'make-up exams, re-FAT, improvement',
    about: 'backlogs',
    facts: [
      ['0', 'points until an F or N is cleared'],
      ['E', 'the best a make-up exam can give'],
      ['14 days', 'to apply for a re-FAT'],
      ['1', 'course a semester for improvement'],
    ],
    questions: ['how do i clear an N2', 'should i do grade improvement'],
    sections: [
      {
        id: 'clearing-backlogs',
        heading: 'how do you clear an F or N grade?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'an F or N grade counts as 0 points in your CGPA until cleared, and once cleared the repeated course counts once. with an N grade, parts you already cleared do not need to be repeated; with an F grade, you repeat the whole course.',
          },
          {
            type: 'terms',
            items: [
              [
                'registering again',
                'take the course in a later fall, winter, summer or weekend semester. before the final semester, this or changing the elective is the only option under version 4.0.',
              ],
              [
                'make-up exam (version 5.0 only, joined 2025-26 or later)',
                'held after results for F and N1 grades in theory courses, with or without a lab. you get one chance, and the best grade it can give is E.',
              ],
              [
                'arrear exam after the final semester',
                'every part of the course has to be registered. version 5.0 allows it for F, N1 and N3; version 4.0 names no limit.',
              ],
              [
                'changing the elective',
                'an F in an elective can be cleared with another elective the regulations allow. you pay for the new course, and your school can say which ones count.',
              ],
              [
                'taking the next-level course',
                'allowed with an F in the earlier course. with an N grade, allowed only if the theory part is cleared.',
              ],
            ],
          },
        ],
      },
      {
        id: 're-fat',
        heading: 'when is a re-FAT allowed?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'a re-FAT is granted only for more than a week in hospital or a death in the family. you must apply with proof within 14 days after FAT ends.',
          },
        ],
      },
      {
        id: 'weekend-and-summer',
        heading: 'how do weekend and summer semesters work?',
        blocks: [
          {
            type: 'list',
            items: [
              'weekend intra semester (WEI): runs during the fall and winter semesters for backlog courses. which grades qualify is set each time; fall WEI 2026-27 took N grades only. students attend classes and write a mid-term exam and FAT.',
              'summer semester: runs during the summer vacation for F and N backlogs, with no credit limit. the notice for each summer says who can register, how many courses you can take and which exams there are.',
            ],
          },
          {
            type: 'paragraph',
            content:
              'the 9 CGPA attendance exemption does not apply in summer or weekend semesters.',
          },
        ],
      },
      {
        id: 'grade-improvement',
        heading: 'how does grade improvement work?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'grade improvement is for a course you have already passed, with no minimum or maximum grade listed. it is allowed once per course, one course per semester, and more in the final year.',
          },
          {
            type: 'paragraph',
            content:
              'you take the whole course again and it counts inside your semester credit limit. it is not allowed for SWAYAM NPTEL courses, and under version 5.0 taking it ends eligibility for a university rank. the regulations do not say which grade counts if the new one is lower, so confirm with your school before registering.',
          },
        ],
      },
    ],
    source: ACADEMIC_SOURCE,
    tools: [
      { label: 'GPA and CGPA calculator', href: '/features/vtop/grades' },
      { label: 'academic calendar', href: '/features/vtop/calendar' },
    ],
    related: ['grading', 'exams', 'attendance'],
  },
  {
    slug: 'attendance',
    topic: 'rules',
    title: 'VIT attendance rules and 75% policy',
    h1: 'VIT attendance policy',
    summary: 'the 75% rule, OD and medical leave, FAT debarment and the 9 CGPA exemption.',
    description:
      'the 75% attendance rule at VIT, how OD and medical leave work, FAT debarment and N2 grades, and the 9 CGPA exemption.',
    checked: '2026-12-31',
    picture: 'attendance',
    at: 'sjt',
    card: 'the 75% rule, OD and the 9 CGPA rule',
    about: 'attendance',
    facts: [
      ['75%', 'in every course'],
      ['3', 'checks, before CAT 1, CAT 2 and FAT'],
      ['N2', 'if you are debarred from FAT'],
      ['9.00', 'CGPA for the exemption'],
    ],
    questions: ['how many classes can i miss', 'does OD count as present'],
    sections: [
      {
        id: 'minimum-attendance',
        heading: 'what is the minimum attendance at VIT?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'you need at least 75% attendance in each course, counted from the day of registration. for a course added during add/drop, attendance counts from the day it was added.',
          },
          {
            type: 'paragraph',
            content:
              'attendance is checked three times each semester: before CAT 1, before CAT 2, and on the last instructional day before FAT. attendance rules also apply to audit courses.',
          },
          {
            type: 'paragraph',
            content:
              'VTOP rounds attendance up to the next whole percent, so anything above 74% shows as 75%. 20 of 27 classes is 74.07% and shows as 75%. 37 of 50 is exactly 74% and is short.',
          },
        ],
      },
      {
        id: 'od-and-medical',
        heading: 'do OD and medical leave count as attendance?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'yes. when your OD or medical leave is processed, you get attendance for the classes you missed. until then they show as absent, so your percentage can go up later.',
          },
          {
            type: 'paragraph',
            content:
              'for an illness that keeps you away much longer, the regulations offer a break of study, requested through your proctor.',
          },
        ],
      },
      {
        id: 'debarment',
        heading: 'what happens if you fall below 75%?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'falling below 75% on VTOP debars you from that exam. being debarred from FAT gives an N2 grade, which carries 0 grade points and must be cleared as a backlog.',
          },
        ],
      },
      {
        id: 'nine-cgpa-rule',
        heading: 'how does the 9 CGPA attendance rule work?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'a student with a CGPA of 9.00 or more and no current backlog is exempt from the 75% rule under the regulations. the list is made again before each exam, so falling below 9.00 ends the exemption.',
          },
          {
            type: 'paragraph',
            content:
              'the exemption does not apply in summer or weekend semesters. the 2026-27 circulars only repeat the 75% rule, so confirm with your proctor before relying on it.',
          },
        ],
      },
    ],
    source: ACADEMIC_SOURCE,
    tools: [{ label: 'attendance calculator', href: '/features/vtop/attendance' }],
    related: ['exams', 'backlogs', 'grading'],
  },
  {
    slug: 'exams',
    topic: 'rules',
    title: 'VIT CAT 1, CAT 2 and FAT exam rules',
    h1: 'VIT CAT and FAT exams',
    summary: 'marks weightage, CAT 2 open-book rules, FAT pass mark and missing an exam.',
    description:
      'marks weightage, CAT 2 open-book rules, FAT pass marks, digital assignments and what happens if you miss an exam.',
    checked: '2026-12-31',
    picture: 'exams',
    at: 'library',
    card: 'marks, open book and pass marks',
    about: 'the exams',
    facts: [
      ['50', 'marks in each CAT, 1.5 hours'],
      ['100', 'marks in FAT, 3 hours'],
      ['40', 'of those 100 needed to pass'],
      ['open book', 'for CAT 2'],
    ],
    questions: ['help me plan for CAT 1', 'what is allowed in CAT 2'],
    sections: [
      {
        id: 'weightage',
        heading: 'how are marks split across CAT, internals and FAT?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'a theory course is marked out of 100 across CAT 1, CAT 2, internal assessments and FAT. a lab course is 60 for semester work and 40 for the lab FAT. in a course with both, theory and lab are combined by credits, 3 to 1 for most 4-credit courses.',
          },
          {
            type: 'split',
            parts: [
              ['CAT 1', 15, '1.5 hours'],
              ['CAT 2', 15, '1.5 hours'],
              ['internals', 30, 'quizzes, DAs, projects'],
              ['FAT', 40, '3 hours'],
            ],
          },
        ],
      },
      {
        id: 'cat-rules',
        heading: 'what are the CAT 1 and CAT 2 rules?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'CAT 1 and CAT 2 are 90 minutes and 50 marks each, scaled down to 15 marks each. dates are in the academic calendar. the regulations do not fix the portion for each CAT, so go by what your teacher announces, and use past papers for the question pattern.',
          },
          {
            type: 'paragraph',
            content:
              'CAT 2 is an open-book exam. you can bring any number of books and handwritten notebooks. printouts and slides are not on that list.',
          },
        ],
      },
      {
        id: 'internals',
        heading: 'how do digital assignments and quizzes work?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'quizzes, digital assignments and projects share the 30 internal marks, usually as three of 10, two of 15 or one of 30. the teacher picks the kind and the split before the semester starts and tells the class. digital assignments are uploaded on VTOP before the deadline your teacher sets.',
          },
        ],
      },
      {
        id: 'fat-pass-mark',
        heading: 'what is the FAT pattern and pass mark?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'FAT is a 3-hour exam for 100 marks on the whole course, scaled down to 40. the question pattern varies by course.',
          },
          {
            type: 'paragraph',
            content:
              'to pass, you need at least 40% in the theory FAT (40 out of 100), at least 50% in any lab or project part, and at least 50 overall for courses with a lab or project. theory-only courses use the relative pass mark, never above 50. there is no minimum mark for CATs or internals.',
          },
        ],
      },
      {
        id: 'missing-exam',
        heading: 'what happens if you miss a CAT or FAT?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'a missed CAT loses its marks. a re-CAT is given for illness, especially a hospital stay, and for placement if attendance is enough. for internships, version 5.0 allows it for any CAT, and version 4.0 only for CAT 1 when the school dean approved an internship at a university abroad. a re-FAT is given only for more than a week in hospital or a death in the family; apply with proof within 14 days after FAT ends.',
          },
        ],
      },
    ],
    source: ACADEMIC_SOURCE,
    tools: [
      { label: 'past papers', href: '/features/past-papers' },
      { label: 'academic calendar', href: '/features/vtop/calendar' },
    ],
    related: ['grading', 'attendance', 'backlogs'],
  },
  {
    slug: 'ffcs',
    topic: 'rules',
    title: 'FFCS credits and registration at VIT',
    h1: 'VIT FFCS registration',
    summary:
      'what FFCS means, semester credits, class timings, registration steps, add/drop, withdrawal and audit.',
    description:
      'what FFCS means at VIT, semester credit limits, class timings, registration steps, add/drop, course withdrawal and auditing.',
    checked: '2026-12-31',
    picture: 'ffcs',
    at: 'gandhi',
    card: 'credits, slots and registration',
    about: 'FFCS',
    facts: [
      ['16 to 27', 'credits in a semester'],
      ['50 min', 'of class a week is one credit'],
      ['3 days', 'to add or drop a course'],
      ['8.0', 'CGPA to audit a course'],
    ],
    questions: ['help me pick my courses', 'which slots are free on friday'],
    sections: [
      {
        id: 'what-is-ffcs',
        heading: 'what is FFCS in VIT?',
        blocks: [
          {
            type: 'paragraph',
            content: [
              {
                text: 'FFCS stands for fully flexible credit system. starting from the second semester of b.tech, students pick their courses, slots and faculty to build a timetable. you can test combinations beforehand in the ',
              },
              { text: 'course planner', href: '/planner' },
              { text: '.' },
            ],
          },
        ],
      },
      {
        id: 'credits',
        heading: 'how many credits can you take in a semester?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'in a normal fall or winter semester you take at least 16 and at most 27 credits, usually about 23. in your last registration you may take fewer than 16, and a summer semester has no credit limit, though its notice says how many courses you can take. the total for your degree is in the curriculum page on VTOP. for CSE from 2025-26 it is 160 graded credits plus a few ungraded ones.',
          },
          {
            type: 'terms',
            items: [
              ['theory', 'one 50 minute class or tutorial a week is one credit.'],
              ['lab', '100 minutes a week is one credit.'],
            ],
          },
        ],
      },
      {
        id: 'class-timings',
        heading: 'when do theory and lab slots run?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'classes run monday to friday (winter 2026-27 schedule). theory classes last 50 minutes starting on the hour from 8:00 am to 12:00 pm, lunch runs 12:50 to 2:00 pm, and afternoon slots start at 2, 3, 4, 5 and 6 pm plus a last slot from 7:01 to 7:50 pm. first theory slots are A1 and A2 on monday, B1 and B2 on tuesday, C1 and C2 on wednesday, D1 and D2 on thursday, and E1 and E2 on friday.',
          },
          {
            type: 'table',
            headers: ['session', 'lab periods'],
            rows: [
              ['morning', '8:00 to 9:40, 9:51 to 11:30 am, 11:40 am to 1:20 pm'],
              ['afternoon', '2:00 to 3:40, 3:51 to 5:30, 5:40 to 7:20 pm'],
            ],
          },
        ],
      },
      {
        id: 'registration-steps',
        heading: 'what are the FFCS registration steps?',
        blocks: [
          {
            type: 'list',
            ordered: true,
            items: [
              'fill the wish list on VTOP. it is compulsory, and only those who fill it can register.',
              'your school decides which courses, slots and teachers to offer.',
              'register on the announced day. seats go first come, first served.',
              'use add/drop in the first three days of classes, if seats are left.',
            ],
          },
        ],
      },
      {
        id: 'add-drop-withdraw-audit',
        heading: 'how do add/drop, withdrawal and audit work?',
        blocks: [
          {
            type: 'terms',
            items: [
              [
                'add/drop',
                'the first three instructional days. a dropped course leaves no trace, and attendance for an added course counts from the day it was added.',
              ],
              [
                'withdrawal',
                'three instructional days announced after CAT 1 marks. it shows as W with no GPA effect and is not a backlog. it cannot usually take you below 16 credits, except in the final year, and backlog courses cannot be withdrawn until they are cleared. you pay the re-registration charge while withdrawing, and it only counts if that is paid in time.',
              ],
              [
                'audit',
                'needs a CGPA of 8.0 or more. one a semester, more in the graduating year, and two in the whole b.tech. attendance and exams still apply, and a completed audit shows as U with no GPA effect.',
              ],
            ],
          },
        ],
      },
    ],
    source: ACADEMIC_SOURCE,
    tools: [
      { label: 'course planner', href: '/planner' },
      { label: 'timetable', href: '/features/vtop/timetable' },
    ],
    related: ['minor-and-honours', 'grading', 'attendance'],
  },
  {
    slug: 'minor-and-honours',
    topic: 'rules',
    title: 'VIT minor, honours and second major',
    h1: 'VIT minor and honours',
    summary: 'extra credit and grade rules for a minor or honours degree, plus the honours club.',
    description:
      'extra credit and grade requirements for a minor or honours degree at VIT under regulations 4.0 and 5.0, plus the honours club.',
    checked: '2026-12-31',
    picture: 'minors',
    at: 'mb',
    card: 'extra credits and the grades needed',
    about: 'minors and honours',
    facts: [
      ['18 to 20', 'extra credits for a minor'],
      ['40', 'extra credits for a second major'],
      ['7.5', 'average needed in a minor'],
      ['27', 'credit limit, still the same'],
    ],
    questions: ['is a minor worth it', 'what minors can i take'],
    sections: [
      {
        id: 'minor-degree',
        heading: 'what is a minor degree at VIT?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'a minor is earned by completing extra courses from one basket of another discipline on top of the credits for your degree.',
          },
          {
            type: 'paragraph',
            content:
              'the regulations ask for at least 18 extra credits, with an average of 7.5 in those courses. your curriculum on VTOP has the exact number: for CSE from 2025-26 it is 20.',
          },
        ],
      },
      {
        id: 'honours-degree',
        heading: 'what is an honours degree at VIT?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'an honours degree needs at least 18 extra credits in your own discipline. your curriculum on VTOP has the exact number: for CSE from 2025-26 it is 20. version 4.0 also asks for an average of 7.5 in those courses.',
          },
          {
            type: 'table',
            headers: ['option', 'version 5.0', 'version 4.0'],
            rows: [
              [
                'minor',
                '18 or more extra credits, 7.5 average',
                '18 or more extra credits, 7.5 average',
              ],
              ['honours', '18 or more extra credits', '18 or more extra credits, 7.5 average'],
              ['second major', '40 extra credits', 'not listed'],
            ],
          },
        ],
      },
      {
        id: 'cgpa-and-credits',
        heading: 'do minor or honours courses change CGPA or credit limits?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'no. neither a minor nor an honours degree changes your CGPA, and neither raises the normal semester credit limit of 27 credits.',
          },
        ],
      },
      {
        id: 'honours-club',
        heading: 'how is the honours club different?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'the honours club is a separate recognition rather than a degree. eligibility requires a CGPA of 9.25 or more, no F grade, and never having been debarred from an exam.',
          },
        ],
      },
    ],
    source: ACADEMIC_SOURCE,
    tools: [
      { label: 'course planner', href: '/planner' },
      { label: 'GPA and CGPA calculator', href: '/features/vtop/grades' },
    ],
    related: ['ffcs', 'grading', 'backlogs'],
  },
  {
    slug: 'hostel-rules',
    topic: 'hostels',
    title: 'VIT hostel and outing timings',
    h1: 'VIT hostel rules',
    summary:
      'gate and biometric timings, outing and leave rules, fresher checklist and banned items.',
    description:
      'VIT Vellore hostel gate and biometric timings, outing and leave rules, what to bring as a fresher and items not allowed in rooms.',
    checked: '2026-12-31',
    picture: 'hostel',
    at: 'hostel',
    card: 'gate times, outings and what to bring',
    about: 'hostel rules',
    facts: [
      ['7:00 pm', 'main gate closes'],
      ['8:30 pm', 'hostel gate closes'],
      ['2 hours', 'for an outing on a class day'],
      ['2', 'trips home a month'],
    ],
    questions: ['can i go out on sunday', 'what should i pack'],
    sections: [
      {
        id: 'hostel-timings',
        heading: 'what are the hostel gate and biometric timings?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'hostel residents must return through the main gate by 7:00 pm and the hostel gate by 8:30 pm. biometric attendance is taken daily in your own block, and quiet hours run from 9:00 pm to 6:00 am. 7:00 pm is the official time for everyone, though in practice men can come back until 8:30 pm.',
          },
          {
            type: 'evening',
            rows: [
              ['main gate', 'open until 7:00 pm', 18, 19],
              ['hostel gate', 'open until 8:30 pm', 18, 20.5],
              ["men's biometric", '9:00 to 10:15 pm', 21, 22.25],
              ["women's biometric", '8:30 to 9:45 pm', 20.5, 21.75],
              ['quiet hours', '9:00 pm to 6:00 am', 21, 24],
            ],
          },
          {
            type: 'paragraph',
            content:
              'the official times are printed on the hostel joint affidavit forms, which are from 2023 to 2025. your block notice and VTOP come first, so check them for the timings now.',
          },
        ],
      },
      {
        id: 'outing-and-leave',
        heading: 'what are the outing and leave rules?',
        blocks: [
          {
            type: 'terms',
            items: [
              [
                'outings',
                'one a day, up to 2 hours outside class time on class days, up to 4 hours on weekends and holidays, and never past the gate time.',
              ],
              [
                'first years',
                'no outings for the first three to four months, so they usually start in november, once the joint affidavit is handed in.',
              ],
              [
                'home or local guardian leave',
                'at most twice a month, with parent approval and permission before any night away.',
              ],
              ['visitors', 'no day scholars, former students or visitors inside hostel blocks.'],
            ],
          },
        ],
      },
      {
        id: 'what-to-bring',
        heading: 'who stays in hostels and what should freshers bring?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'UG and PG students live on campus; only those living within 65 km may be day scholars. freshers report one day before orientation between 9:00 am and 6:00 pm.',
          },
          {
            type: 'paragraph',
            content:
              'the hostels have wi-fi, study dormitories, laundry and round-the-clock security, and rooms come with a cot, chair, study table, lamp, bookshelf and cupboard. bring a mattress, pillow, bed sheets, bucket, mug, a cupboard lock and a room lock with a key for each roommate (shops nearby sell these).',
          },
          {
            type: 'paragraph',
            content:
              'submit the hostel joint affidavit from the hostels page typed on ₹200 non-judicial stamp paper, signed by student and parent with witness and attestation fields filled: men hand it to the UG admission office and women to their block supervisor.',
          },
        ],
      },
      {
        id: 'not-allowed',
        heading: 'what is not allowed in hostel rooms?',
        blocks: [
          {
            type: 'list',
            items: [
              'not allowed (can be taken away): cooking, kettles, induction stoves, irons, air coolers, speakers, musical instruments, motor vehicles and pets. bicycles are fine in their areas.',
              'never allowed: smoking, alcohol, drugs, ragging, fighting, gambling, trading or lending. the hostel forms advise against keeping much cash or costly items in rooms.',
            ],
          },
        ],
      },
    ],
    source: [
      {
        text: "rules come from the men's and ladies hostel forms and the 2026-27 freshers' hostel sheet on the ",
      },
      { text: 'VIT hostels page', href: HOSTELS_URL },
      {
        text: ' (read on 31 december 2026). the forms are from 2023 to 2025, so a block notice can differ.',
      },
    ],
    tools: [{ label: 'mess menu', href: '/features/mess-menu' }],
    related: ['hostel-fees', 'clubs', 'attendance'],
  },
  {
    slug: 'clubs',
    topic: 'campus',
    title: 'VIT Vellore clubs and chapters',
    h1: 'VIT clubs and chapters',
    summary: 'clubs and chapters from the official list, by what they do.',
    description:
      'the clubs and chapters at VIT Vellore by what they do: coding, robotics, music, dance, debate, literary, social service, sports, IEEE, ACM and other societies.',
    checked: '2026-12-31',
    picture: 'clubs',
    at: 'gate',
    card: 'clubs and chapters by what they do',
    about: 'clubs',
    facts: [
      ['164', 'clubs and chapters'],
      ['11 feb', 'riviera 2027 starts'],
    ],
    questions: ['which club should i join', 'which clubs do web development'],
    sections: [
      {
        id: 'technical-clubs',
        heading: 'which technical clubs are there?',
        blocks: [
          {
            type: 'terms',
            items: [
              [
                'coding and apps',
                "apple developers group (ADG), GDG on campus (it used to be GDSC, and runs devjams and women techies), mozilla firefox club and linux user's group.",
              ],
              [
                'AI, blockchain and IoT',
                'the AI and ML club, VIT blockchain community and IoThinC.',
              ],
              [
                'robots and hardware',
                'RoboVITics, the electronics club (TEC), creation lab and the VIT amateur radio club (VARC).',
              ],
              ['games', 'technology and gaming club (TAG).'],
              [
                'business and finance',
                'E-Cell, CSED, dream merchants, bulls and bears, and AdMark for marketing.',
              ],
              [
                'science',
                'alpha bio cell, SABEST for bioengineering, gurutva for physics, the catalyst club for chemistry, and the astronomy club.',
              ],
              ['design and media', "archi-tech, multimedia club and the visual blogger's club."],
              ['others', 'digit squad, innovators quest and E2PC for energy and environment.'],
            ],
          },
        ],
      },
      {
        id: 'arts-and-culture',
        heading: 'which arts and culture clubs are there?',
        blocks: [
          {
            type: 'terms',
            items: [
              [
                'music',
                'music club, for singers and instrumentalists. it runs monday music on the greenos stage. also beat boxing club and SPIC MACAY.',
              ],
              ['dance and theatre', 'dance club, dramatics club and the comedy club.'],
              [
                'speaking and quizzes',
                'DebSoc for debate, VIT MUNSoc, quiz club, anchoring group and TEDxVIT.',
              ],
              [
                'art, photos and film',
                'fine arts club, creativity club, photography club, film society, VIT animation and pixelate.',
              ],
              [
                'more',
                'community radio, otaku club for anime and fandoms, heritage club and VIT spartans.',
              ],
            ],
          },
        ],
      },
      {
        id: 'literary-social-health',
        heading: 'which literary, social and health clubs are there?',
        blocks: [
          {
            type: 'terms',
            items: [
              [
                'literary',
                'english, french, german, hindi, tamil, telugu, malayalam, kannada, marathi, bengali, punjabi, gujarati, assamese and odia associations, the book club, the national digital library club and the hindu education plus club.',
              ],
              [
                'social service',
                'NSS, NCC, youth red cross, red ribbon club, rotaract, leo club, anokha, ayuda, becoming I foundation, FEPSI, 5th pillar, juvenile care, uddeshya and HEARTS.',
              ],
              [
                'environment',
                "solai club, zero waste management club, nature lover's club and vriksh.",
              ],
              [
                'sports and health',
                'sports, cycling, trekking, skating, yoga, fitness, health, nutrition, culinary, cubing and board games clubs, and smile over stress for mental health.',
              ],
            ],
          },
        ],
      },
      {
        id: 'chapters',
        heading: 'what are chapters, and which ones are there?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'a chapter is the campus branch of a professional society. most run workshops, talks and competitions in one field.',
          },
          {
            type: 'terms',
            items: [
              ['computing', 'ACM, CSI and the IEEE computer society.'],
              [
                'IEEE',
                'the student branch, women in engineering, and societies for robotics, communications, signal processing, power, circuits and more.',
              ],
              ['electronics', 'IET, IETE, ISA, ISOI and the optical society.'],
              ['mechanical', 'ASME, SAE, IMechE, SME, AMSI, ISHRAE, ASHRAE, IISE and ASM.'],
              ['civil', 'ASCE, IGS, ISET, ICI and IWRS.'],
              ['chemical, bio and energy', 'AIChE, IIChE, SBE, BRSI, SPE, SESI, ISGF and AEE.'],
              ['maths and space', 'SIAM, VITMAS, sigma xi and SEDS.'],
              ['design', 'IxDA, IDSA, ADI and NASA India for architecture students.'],
              ['open to all fields', 'ISTE, institution of engineers, toastmasters and oikos.'],
            ],
          },
        ],
      },
      {
        id: 'joining-clubs',
        heading: 'how do you join a club?',
        blocks: [
          {
            type: 'paragraph',
            content:
              "registration usually opens in august or september. the exact dates and how many you can join come by VIT email, not on the website. for questions, write to the office of students' welfare at events.sw@vit.ac.in.",
          },
        ],
      },
      {
        id: 'annual-fests',
        heading: 'what are the main annual fests?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'the two big ones are riviera, a 4-day cultural fest on 11 to 14 february 2027, and gravitas, a 3-day technical fest in the fall semester. yantra is a smaller technical fest in the winter semester, with hackathons and workshops run by clubs. the last one was 7 to 15 february 2026, and the 2027 dates are not out.',
          },
        ],
      },
    ],
    source: [
      { text: 'names are from the official ' },
      { text: 'clubs', href: 'https://vit.ac.in/campus-category/clubs' },
      { text: ' and ' },
      { text: 'chapters', href: 'https://vit.ac.in/campus-category/chapters' },
      {
        text: ' pages. most of those lists were last edited in 2024, and a club can be renamed, stop or start after that.',
      },
    ],
    tools: [
      { label: 'academic calendar', href: '/features/vtop/calendar' },
      { label: 'attendance calculator', href: '/features/vtop/attendance' },
    ],
    related: ['riviera', 'hostel-rules', 'ffcs'],
  },
  {
    slug: 'fees',
    topic: 'hostels',
    title: 'VIT Vellore B.Tech fees 2026-27, category 1 to 5',
    h1: 'VIT Vellore B.Tech fees',
    summary: 'tuition for categories 1 to 5 and what the first year costs with hostel.',
    description:
      'VIT Vellore B.Tech tuition fees for 2026-27 by category 1 to 5 and branch, what the categories mean, and the first year total with hostel and mess.',
    checked: '2026-12-31',
    picture: 'fees',
    at: 'smv',
    card: 'tuition for categories 1 to 5',
    about: 'fees',
    facts: [
      ['₹1,95,000', 'CSE and ECE, category 1'],
      ['₹4,90,000', 'CSE and ECE, category 5'],
      ['₹5,000', 'deposit, refundable'],
    ],
    questions: ['what does category 3 cost with hostel', 'can i change my category'],
    sections: [
      {
        id: 'tuition',
        heading: 'what is the B.Tech tuition fee in each category?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'this is the tuition for one year at the Vellore campus for students who joined in 2026-27. CSE, IT, ECE, EEE and mechanical are all in group B.',
          },
          {
            type: 'table',
            headers: ['category', 'group A', 'group B', 'group C'],
            rows: [
              ['1', '₹1,73,000', '₹1,95,000', '₹2,07,000'],
              ['2', '₹2,32,000', '₹3,04,000', '₹2,66,000'],
              ['3', '₹3,40,000', '₹4,02,000', '₹3,74,000'],
              ['4', '₹3,65,000', '₹4,45,000', '₹3,99,000'],
              ['5', '₹3,95,000', '₹4,90,000', '₹4,29,000'],
            ],
          },
          {
            type: 'list',
            items: [
              'group A: biotechnology, chemical and civil.',
              'group B: all CSE branches, IT, ECE, EEE, EIE, mechanical and every other branch.',
              'group C: civil with L&T.',
            ],
          },
          {
            type: 'paragraph',
            content:
              'a refundable caution deposit of ₹5,000 is added in the first year. this is for students who joined in 2026-27; earlier batches can see their own fee on VTOP.',
          },
        ],
      },
      {
        id: 'categories',
        heading: 'what does the fee category mean?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'the category changes only the fee. classes, teachers and the degree are the same. categories 1 to 4 count as scholarship categories, category 5 is the full fee, and category 0 pays no tuition.',
          },
          {
            type: 'paragraph',
            content:
              'seats go strictly by VITEEE rank. you pick campus, branch and category from what is still open at your turn, and none of the three can be changed after allotment. no official rank range for a category is published.',
          },
        ],
      },
      {
        id: 'first-year-total',
        heading: 'how much does the first year cost with hostel?',
        blocks: [
          {
            type: 'paragraph',
            content:
              "an example for group B in a men's 4 bed non-AC room with veg mess: ₹3,56,200 in category 1, or ₹6,51,200 in category 5. that is tuition, room and mess for the year, the hostel admission fee of ₹15,000 and both caution deposits. ₹20,000 of it is refundable.",
          },
          {
            type: 'paragraph',
            content: [
              { text: 'every room and mess price is on the ' },
              { text: 'hostel fees page', href: '/guides/hostel-fees' },
              { text: '.' },
            ],
          },
        ],
      },
    ],
    source: [
      { text: 'fees are from the ' },
      { text: 'VIT fee structure page', href: 'https://vit.ac.in/admission/ug/fee-structure' },
      { text: ', for 2026-27. NRI and foreign category fees are different.' },
    ],
    tools: [
      { label: 'past papers', href: '/features/past-papers' },
      { label: 'course planner', href: '/planner' },
    ],
    related: ['hostel-fees', 'placements', 'grading'],
  },
  {
    slug: 'hostel-fees',
    topic: 'hostels',
    title: 'VIT Vellore hostel fees 2026-27 for men and women',
    h1: 'VIT Vellore hostel fees',
    summary: 'room and mess prices for every first year room, deposits and refunds.',
    description:
      "VIT Vellore hostel fees 2026-27 for first years: men's and ladies hostel rooms by bed count, AC or non-AC, veg, non-veg and special mess, plus deposits and refunds.",
    checked: '2026-12-31',
    picture: 'hostel-fees',
    at: 'hostelF',
    card: 'every room, with mess',
    about: 'hostel fees',
    facts: [
      ['₹1,20,700', 'the lowest, 6 bed non-AC with veg mess'],
      ['₹2,49,400', 'the highest, 3 bed apartment with special mess'],
      ['₹30,000', 'admission fee and deposit on top'],
      ['44', 'washes included'],
    ],
    questions: ['cheapest AC room for girls', 'what if i change my mess'],
    sections: [
      {
        id: 'what-is-included',
        heading: 'what does the hostel fee include?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'the prices below are for room and mess together, for the whole year. laundry is included, up to 44 washes. everyone also pays a ₹15,000 admission fee, which is not refunded, and a ₹15,000 caution deposit, which is.',
          },
        ],
      },
      {
        id: 'mens-regular',
        heading: "what are the men's hostel fees in blocks N and P?",
        blocks: [
          {
            type: 'table',
            headers: ['room', 'veg', 'non-veg', 'special'],
            rows: [
              ['6 bed non-AC', '₹1,20,700', '₹1,30,900', '₹1,43,600'],
              ['6 bed AC', '₹1,47,100', '₹1,57,300', '₹1,70,000'],
              ['4 bed non-AC', '₹1,26,200', '₹1,36,400', '₹1,49,100'],
              ['4 bed AC', '₹1,56,300', '₹1,66,500', '₹1,79,200'],
              ['3 bed non-AC', '₹1,33,400', '₹1,43,600', '₹1,56,300'],
              ['3 bed AC', '₹1,70,200', '₹1,80,400', '₹1,93,100'],
              ['2 bed non-AC', '₹1,40,900', '₹1,51,100', '₹1,63,800'],
              ['2 bed AC', '₹1,77,500', '₹1,87,700', '₹2,00,400'],
            ],
          },
        ],
      },
      {
        id: 'mens-deluxe',
        heading: "what are the men's hostel fees in block Q?",
        blocks: [
          { type: 'paragraph', content: 'block Q is the deluxe block. every room has AC.' },
          {
            type: 'table',
            headers: ['room', 'veg', 'non-veg', 'special'],
            rows: [
              ['8 bed', '₹1,57,800', '₹1,68,000', '₹1,80,700'],
              ['6 bed', '₹1,68,300', '₹1,78,500', '₹1,91,200'],
              ['4 bed', '₹1,80,000', '₹1,90,200', '₹2,02,900'],
              ['3 bed', '₹1,96,600', '₹2,06,800', '₹2,19,500'],
              ['2 bed', '₹2,11,900', '₹2,22,100', '₹2,34,800'],
            ],
          },
        ],
      },
      {
        id: 'ladies-ug',
        heading: 'what are the ladies hostel fees for UG students?',
        blocks: [
          {
            type: 'table',
            headers: ['room', 'veg', 'non-veg', 'special'],
            rows: [
              ['B block 4 bed non-AC', '₹1,26,200', '₹1,36,400', '₹1,49,100'],
              ['F block 6 bed AC, bunk beds', '₹1,47,100', '₹1,57,300', '₹1,70,000'],
              ['F block 4 bed AC, bunk beds', '₹1,56,300', '₹1,66,500', '₹1,79,200'],
              ['G block 6 bed non-apartment', '₹1,93,200', '₹2,03,400', '₹2,16,100'],
              ['G block 4 bed non-apartment', '₹2,05,700', '₹2,15,900', '₹2,28,600'],
              ['G block 3 bed non-apartment', '₹2,19,500', '₹2,29,700', '₹2,42,400'],
              ['G block 4 bed apartment', '₹2,15,200', '₹2,25,400', '₹2,38,100'],
              ['G block 3 bed apartment', '₹2,26,500', '₹2,36,700', '₹2,49,400'],
            ],
          },
        ],
      },
      {
        id: 'ladies-pg',
        heading: 'what are the ladies hostel fees for PG students?',
        blocks: [
          {
            type: 'table',
            headers: ['room', 'veg', 'non-veg', 'special'],
            rows: [
              ['B block 4 bed non-AC', '₹1,26,200', '₹1,36,400', '₹1,49,100'],
              ['B block 2 bed non-AC', '₹1,40,900', '₹1,51,100', '₹1,63,800'],
              ['B block 1 bed non-AC', '₹1,60,400', '₹1,70,600', '₹1,83,300'],
              ['D and F block 4 bed AC, bunk beds', '₹1,56,300', '₹1,66,500', '₹1,79,200'],
              ['D and F block 1 bed AC', '₹2,14,200', '₹2,24,400', '₹2,37,100'],
              ['S block 4 bed deluxe', '₹1,80,000', '₹1,90,200', '₹2,02,900'],
              ['S block 3 bed deluxe', '₹1,96,600', '₹2,06,800', '₹2,19,500'],
              ['S block 2 bed deluxe', '₹2,11,900', '₹2,22,100', '₹2,34,800'],
            ],
          },
        ],
      },
      {
        id: 'changing-mess',
        heading: 'can you change the mess later?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'yes, once a month. moving to a costlier mess costs the full difference in the fall semester and half of it in the winter semester. moving to a cheaper one gives no refund.',
          },
        ],
      },
      {
        id: 'refunds',
        heading: 'how much is refunded if you leave the hostel?',
        blocks: [
          {
            type: 'list',
            items: [
              'first years can leave the hostel only if they leave the programme. before it starts the hostel fee comes back in full, and after that 10% is kept.',
              'leaving within 4 months: 10% is kept for each month of stay. part of a month counts as a month.',
              'leaving after 4 months: ₹8,000 with veg mess, ₹9,000 with non-veg or ₹10,300 with special for each complete month left in the academic year.',
              'away for a full semester on a project or internship: 50% back.',
              'the caution deposit comes back after the programme ends.',
            ],
          },
        ],
      },
    ],
    source: [
      { text: 'prices are from the 2026-27 first year fee sheets for the ' },
      {
        text: "men's hostel",
        href: 'https://vit.ac.in/wp-content/uploads/2026/06/MH-First-Year-FEE-structure-Indian-NRI-FOREIGN-Category-2026-27.pdf',
      },
      { text: ' and the ' },
      {
        text: 'ladies hostel',
        href: 'https://vit.ac.in/wp-content/uploads/2026/05/First-year-2026-27.pdf',
      },
      { text: ', indian category, and the ' },
      {
        text: 'refund policy',
        href: 'https://vit.ac.in/wp-content/uploads/2026/05/Hostel-Refund-Policy-26-27.pdf',
      },
      { text: '. later years and NRI students pay different fees, shown on VTOP.' },
    ],
    tools: [{ label: 'mess menu', href: '/features/mess-menu' }],
    related: ['hostel-rules', 'fees', 'clubs'],
  },
  {
    slug: 'placements',
    topic: 'campus',
    title: 'VIT Vellore placements 2026: students placed and offers',
    h1: 'VIT Vellore placements',
    summary: 'students registered and placed each year, dream and super dream offers.',
    description:
      'VIT Vellore placement numbers for 2025-26 and earlier: students registered and placed, dream and super dream offers, companies and what each offer type pays.',
    checked: '2026-12-31',
    picture: 'placements',
    at: 'prp',
    card: 'students placed, offers and pay',
    about: 'placements',
    facts: [
      ['78.4%', 'of registered students placed in 2025-26'],
      ['5,179', 'students placed'],
      ['1,313', 'super dream offers'],
      ['₹6 lakh', 'median pay, 2024-25, whole university'],
    ],
    questions: ['what is a super dream offer', 'how do i prepare for placements'],
    sections: [
      {
        id: 'placed',
        heading: 'how many students get placed at VIT Vellore?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'in 2025-26, 5,179 of the 6,609 students who registered were placed, which is 78.4%. these are all programmes at the Vellore campus together.',
          },
          {
            type: 'bars',
            rows: [
              ['2025-26', 5179, 6609, '78.4%'],
              ['2024-25', 5227, 7398, '70.7%'],
              ['2023-24', 4426, 5498, '80.5%'],
              ['2022-23', 5132, 5936, '86.5%'],
            ],
          },
          {
            type: 'paragraph',
            content:
              'the official chart prints 86.45% for 2025-26. its own numbers work out to 78.4%, so that is what we show.',
          },
        ],
      },
      {
        id: 'dream-super-dream',
        heading: 'what are dream, super dream and marquee offers?',
        blocks: [
          {
            type: 'terms',
            items: [
              ['dream', '₹6 lakh a year or more.'],
              ['super dream', '₹10 lakh a year or more.'],
              ['marquee', '₹20 lakh a year or more.'],
            ],
          },
          {
            type: 'table',
            headers: ['Vellore', 'super dream', 'dream'],
            rows: [
              ['2025-26', '1,313', '1,708'],
              ['2024-25', '1,840', '1,756'],
              ['2023-24', '1,967', '1,341'],
            ],
          },
          {
            type: 'paragraph',
            content:
              'after a super dream placement offer you cannot sit for any other internship or placement. a super dream internship on its own still lets you try for dream and IT services placements. after a dream placement offer you can still try for super dream. after a restricted dream offer, only companies paying ₹20 lakh or more are open to you.',
          },
        ],
      },
      {
        id: 'highest-average',
        heading: 'what is the highest and median package?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'the highest for the 2026 batch is ₹1 crore a year, across all four VIT campuses. the university publishes no average.',
          },
          {
            type: 'table',
            headers: ['placed in', 'median pay'],
            rows: [
              ['2024-25', '₹6 lakh'],
              ['2023-24', '₹8.99 lakh'],
              ['2022-23', '₹9 lakh'],
            ],
          },
          {
            type: 'paragraph',
            content:
              'the medians are for 4-year engineering degrees, from the NIRF 2026 filing. it covers the university as one and does not split campuses.',
          },
        ],
      },
      {
        id: 'all-campuses',
        heading: 'how many companies visit?',
        blocks: [
          {
            type: 'paragraph',
            content:
              '1,016 companies in 2025-26, 1,079 in 2024-25 and 868 in 2023-24, for all four VIT campuses together.',
          },
          {
            type: 'paragraph',
            content:
              'for the 2026 batch, all four VIT campuses together had 12,010 offers and 10,212 students placed by 18 june 2026. those two numbers include internships, so do not read them as Vellore only.',
          },
        ],
      },
    ],
    source: [
      { text: 'numbers are from the career development centre charts on the ' },
      { text: 'placement tracker', href: 'https://vit.ac.in/cdc-tracker' },
      { text: ' and ' },
      { text: 'placement highlights', href: 'https://vit.ac.in/cdc-highlights' },
      { text: ' pages, and the ' },
      { text: 'NIRF 2026 filing', href: 'https://vit.ac.in/files/nirf/Engineering-NIRF-2026.pdf' },
      { text: '.' },
    ],
    tools: [
      { label: 'CGPA calculator', href: '/features/vtop/grades' },
      { label: 'past papers', href: '/features/past-papers' },
    ],
    related: ['grading', 'minor-and-honours', 'fees'],
  },
  {
    slug: 'riviera',
    topic: 'campus',
    title: 'Riviera 2027 dates, VIT Vellore',
    h1: 'VIT Riviera 2027',
    summary: '11 to 14 february 2027, who can take part and what outside students bring.',
    description:
      'Riviera 2027 at VIT Vellore is 11 to 14 february. who can take part, how to register, what students from other colleges must bring, hostel stay, and gravitas dates.',
    checked: '2026-12-31',
    picture: 'riviera',
    at: 'auditorium',
    card: '11 to 14 february, at VIT Vellore',
    about: 'Riviera',
    facts: [
      ['11 to 14 feb', '2027, thursday to sunday'],
      ['1 team', 'from each college in an event'],
      ['3 km', 'from Katpadi station'],
    ],
    questions: ['do i have classes during riviera', 'how do i reach campus from katpadi'],
    sections: [
      {
        id: 'dates',
        heading: 'when is Riviera 2027?',
        blocks: [
          {
            type: 'days',
            month: 'february 2027',
            days: [
              ['thu', 11],
              ['fri', 12],
              ['sat', 13],
              ['sun', 14],
            ],
          },
          {
            type: 'paragraph',
            content:
              'Riviera 2027 runs from thursday 11 february to sunday 14 february 2027 at VIT Vellore. the academic calendar lists it as an event and not as a holiday, so wait for a notice before assuming classes are off.',
          },
        ],
      },
      {
        id: 'taking-part',
        heading: 'who can take part and how do you register?',
        blocks: [
          {
            type: 'list',
            items: [
              'events are open to college students with a valid college ID card.',
              'registration is only on the official Riviera site. there is no on-spot registration.',
              'each college can send one team per event.',
            ],
          },
          {
            type: 'paragraph',
            content:
              'pass prices, the pro show line-up and entry rules for the public were not on the site when we checked.',
          },
        ],
      },
      {
        id: 'other-colleges',
        heading: 'what do students from other colleges need?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'check in at the RnR external desk when you arrive, with printed copies of these. students from other VIT campuses need them too.',
          },
          {
            type: 'list',
            items: [
              'a no objection certificate signed by your dean, principal or director.',
              'aadhaar or another government ID.',
              'the payment receipt that shows you registered.',
              'your college ID card.',
              'the accommodation receipt, if you booked a room.',
            ],
          },
          {
            type: 'paragraph',
            content:
              'paid rooms in the hostels go first come, first served. breakfast and lunch are not included. VIT does not arrange transport. the nearest railway station is Katpadi Junction, about 3 km from campus.',
          },
        ],
      },
      {
        id: 'gravitas',
        heading: 'when is Gravitas?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'Gravitas is the technical fest, held over three days in the fall semester. the last one was 18 to 20 september 2026. the 2027 dates are not out.',
          },
        ],
      },
    ],
    source: [
      { text: 'details are from the ' },
      { text: 'official Riviera site', href: 'https://riviera.vit.ac.in/' },
      {
        text: ' and the 2026-27 academic calendar. they can change, so check there before you travel.',
      },
    ],
    tools: [
      { label: 'academic calendar', href: '/features/vtop/calendar' },
      { label: 'attendance calculator', href: '/features/vtop/attendance' },
    ],
    related: ['clubs', 'attendance', 'exams'],
  },
]

export const getGuide = (slug: string) => GUIDES.find(guide => guide.slug === slug)
