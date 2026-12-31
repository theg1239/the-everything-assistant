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

export interface GuideSection {
  id: string
  heading: string
  blocks: readonly GuideBlock[]
}

export interface Guide {
  slug: string
  title: string
  h1: string
  summary: string
  description: string
  checked: string
  picture: GuidePicture
  sections: readonly GuideSection[]
  source: readonly GuideTextRun[]
  tools: readonly GuideLink[]
  related: readonly string[]
}

const REGULATIONS_V5_URL = 'https://chennai.vit.ac.in/files/Academic-Regulations-5.0.pdf'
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
  h1: 'guides for VIT students',
  description:
    'short guides to VIT grading, attendance, exams, backlogs, FFCS, minor and honours degrees, hostel rules and campus clubs.',
} as const

export const GUIDES: readonly Guide[] = [
  {
    slug: 'grading',
    title: 'VIT grading system and relative grading',
    h1: 'VIT grading system',
    summary: 'grade points from S to F, N1 to N4 codes, relative and fixed ranges, and CGPA.',
    description:
      'how VIT relative and fixed grading work, grade points from S to F, what N1 to N4 mean, passing marks and how CGPA is calculated.',
    checked: '2026-12-31',
    picture: 'grades',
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
            type: 'table',
            headers: ['grade', 'points', 'meaning'],
            rows: [
              ['S', '10', 'pass'],
              ['A', '9', 'pass'],
              ['B', '8', 'pass'],
              ['C', '7', 'pass'],
              ['D', '6', 'pass'],
              ['E', '5', 'pass'],
              ['F', '0', 'fail, below pass range'],
              ['N', '0', 'incomplete, must be cleared'],
              ['W', 'none', 'withdrawn'],
              ['U', 'none', 'completed audit'],
              ['P', 'none', 'passed pass/fail course'],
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
            type: 'list',
            items: [
              'N1: the theory or lab part was not cleared.',
              'N2: debarred from FAT for attendance.',
              'N3: absent in FAT.',
              'N4: malpractice or indiscipline.',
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
              'theory classes with more than 10 students use relative grading, where one class is one course, slot and teacher. your total out of 100 is rounded up to the next whole number first, then graded using the class mean (m) and standard deviation (sd).',
          },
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
              'if nobody reaches S by the formula, the top 5% of the class or 3 students get S; under version 5.0 they also need 80 or more. a grade cannot be promised from marks alone without the class mean and spread.',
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
              'neither version 4.0 nor 5.0 sets a separate minimum CGPA for the degree; all required courses and credits must be passed. university rank goes by CGPA among students who passed every course on the first attempt.',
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
    title: 'clearing F and N backlogs at VIT',
    h1: 'backlogs, re-FAT and grade improvement',
    summary:
      'make-up exams, weekend and summer semesters, arrear exams, re-FAT and grade improvement.',
    description:
      'how to clear F and N grades at VIT through make-up exams, weekend and summer semesters, arrear exams, re-FAT and grade improvement.',
    checked: '2026-12-31',
    picture: 'grades',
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
            type: 'list',
            items: [
              'registering again: take the course in a later fall, winter, summer or weekend semester. before the final semester, this is the only option under version 4.0.',
              'make-up exam (version 5.0 only, joined 2025-26 or later): held after results for F and N1 grades. you get one chance, and the best grade it can give is E.',
              'arrear exam after the final semester: covers F, N1 and N3 under version 5.0, and every F and N grade under version 4.0.',
              'taking the next-level course: allowed with an F in the earlier course. with an N grade, allowed only if the theory part is cleared.',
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
              'summer semester: runs during the summer vacation for F and N backlogs, with no semester credit limit. students attend classes and write a mid-term exam and FAT.',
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
              'you take the whole course again and it counts inside your semester credit limit. it is not allowed for SWAYAM NPTEL courses, and taking it ends eligibility for a university rank. the regulations do not say which grade counts if the new one is lower, so confirm with your school before registering.',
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
    title: 'VIT attendance rules and 75% policy',
    h1: 'VIT attendance policy',
    summary: 'the 75% rule, OD and medical leave, FAT debarment and the 9 CGPA exemption.',
    description:
      'the 75% attendance rule at VIT, how OD and medical leave work, FAT debarment and N2 grades, and the 9 CGPA exemption.',
    checked: '2026-12-31',
    picture: 'attendance',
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
        ],
      },
      {
        id: 'od-and-medical',
        heading: 'do OD and medical leave add attendance?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'no. the other 25% covers everything: illness, medical leave, family, events, OD, clubs and competitions. a medical certificate or OD does not add attendance on top of that 25%.',
          },
          {
            type: 'paragraph',
            content:
              'after a long illness, the option under the regulations is a break of study requested through your proctor.',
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
              'falling below 75% debars you from that exam. being debarred from FAT gives an N2 grade, which carries 0 grade points and must be cleared as a backlog.',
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
    title: 'VIT CAT 1, CAT 2 and FAT exam rules',
    h1: 'CAT 1, CAT 2 and FAT at VIT',
    summary: 'marks weightage, CAT 2 open-book rules, FAT pass mark and missing an exam.',
    description:
      'marks weightage, question patterns, CAT 2 open-book rules, FAT pass marks, digital assignments and what happens if you miss an exam.',
    checked: '2026-12-31',
    picture: 'papers',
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
            type: 'table',
            headers: ['exam', 'weightage', 'duration'],
            rows: [
              ['CAT 1', '15%', '1.5 hours'],
              ['CAT 2', '15%', '1.5 hours'],
              ['quizzes, DAs, projects', '30%', 'varies'],
              ['FAT', '40%', '3 hours'],
            ],
          },
        ],
      },
      {
        id: 'cat-rules',
        heading: 'what are the CAT 1 and CAT 2 rules and pattern?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'both CAT 1 and CAT 2 are descriptive 1.5-hour exams for 50 marks, with 5 questions and sub-questions of 10 marks each. dates are set by the academic calendar each semester. CAT 1 covers around the first 40% of the syllabus, and CAT 2 covers the next 40%.',
          },
          {
            type: 'paragraph',
            content:
              'CAT 2 is an open-book exam. you can bring handwritten notes and textbooks, but printouts of course page material such as slides are not allowed.',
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
              'quizzes, digital assignments and projects share the 30 internal marks, with the split set by the teacher (often three assignments of 10). digital assignments are submitted online through VTOP by the faculty deadline in formats such as coding, reports or presentations, with mandatory turnitin plagiarism checks.',
          },
          {
            type: 'paragraph',
            content:
              'quizzes last 15 to 30 minutes as MCQs or short answers and can be announced or surprise.',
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
              'FAT is a 3-hour descriptive exam covering the entire course, and the question pattern varies by course.',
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
              'a missed CAT loses its marks. a re-CAT is given for hospital stays, internships and placement if attendance is enough. a re-FAT is given only for more than a week in hospital or a death in the family; apply with proof within 14 days after FAT ends.',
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
    title: 'FFCS credits and registration at VIT',
    h1: 'FFCS course registration at VIT',
    summary:
      'what FFCS means, semester credits, class timings, registration steps, add/drop, withdrawal and audit.',
    description:
      'what FFCS means at VIT, semester credit limits, class timings, registration steps, add/drop, course withdrawal and auditing.',
    checked: '2026-12-31',
    picture: 'planner',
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
              'in a normal fall or winter semester you take at least 16 and at most 27 credits, usually about 23. in your last registration you may take fewer than 16, and a summer semester has no credit limit. graduation in b.tech requires 162 credits across every required category, and extra credits in one category do not cover another.',
          },
          {
            type: 'list',
            items: [
              'theory courses: 2 to 4 credits.',
              'lab courses: 1 to 2 credits.',
              'project courses: 2 to 6 credits.',
              'soft skill courses: 1 to 2 credits.',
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
              'submit the online course wishlist.',
              'wait for FFCS dates and your slot to be announced.',
              'pick mandatory courses first, then the ones recommended by your HOD by email.',
              'seats are allocated first come, first served based on priority and availability.',
              'confirm your allocated courses and check the generated timetable.',
              'use add/drop to adjust courses, slots or faculty.',
            ],
          },
        ],
      },
      {
        id: 'add-drop-withdraw-audit',
        heading: 'how do add/drop, withdrawal and audit work?',
        blocks: [
          {
            type: 'list',
            items: [
              'add/drop: the first three instructional days. a dropped course leaves no trace, and attendance for an added course counts from the day it was added.',
              'withdrawal: three instructional days announced after CAT 1 marks. it shows as W with no GPA effect and is not a backlog. it cannot usually take you below 16 credits, and re-registered courses cannot be withdrawn. under version 4.0, taking a withdrawn course again counts as re-registration.',
              'audit: needs a CGPA of 8.0 or more, at most one a semester and two in the whole b.tech. attendance and exams still apply, and a completed audit shows as U with no GPA effect.',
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
    title: 'VIT minor and honours degrees',
    h1: 'minor and honours degrees at VIT',
    summary: 'extra credit and grade rules for a minor or honours degree, plus the honours club.',
    description:
      'extra credit and grade requirements for a minor or honours degree at VIT under regulations 4.0 and 5.0, plus the honours club.',
    checked: '2026-12-31',
    picture: 'grades',
    sections: [
      {
        id: 'minor-degree',
        heading: 'what is a minor degree at VIT?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'a minor is earned by completing extra courses from one basket of another discipline on top of your 162 b.tech graduation credits.',
          },
          {
            type: 'paragraph',
            content:
              'under regulation version 5.0 (joined 2025-26 or later), a minor needs 20 extra credits with an average of 7.5 in those courses. under version 4.0 (from 2021-22), it needs 18 extra credits with the same 7.5 average.',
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
              'an honours degree needs 18 extra credits in your own discipline. under version 4.0, those courses require an average of 7.5; students checking version 5.0 or earlier rules should confirm exact honours conditions with their proctor.',
          },
          {
            type: 'table',
            headers: ['option', 'version 5.0', 'version 4.0'],
            rows: [
              ['minor', '20 extra credits, 7.5 average', '18 extra credits, 7.5 average'],
              ['honours', '18 extra credits in own discipline', '18 extra credits, 7.5 average'],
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
              'no. neither a minor nor an honours degree changes your CGPA, and neither raises the normal semester credit limit of 27 credits. because extra credits in one graduation category do not cover another, these courses are planned alongside your 162 degree credits within regular semester caps.',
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
    title: 'VIT hostel and outing timings',
    h1: 'VIT hostel rules and outing timings',
    summary:
      'gate and biometric timings, outing and leave rules, fresher checklist and banned items.',
    description:
      'VIT Vellore hostel gate and biometric timings, outing and leave rules, what to bring as a fresher and items not allowed in rooms.',
    checked: '2026-12-31',
    picture: 'mess',
    sections: [
      {
        id: 'hostel-timings',
        heading: 'what are the hostel gate and biometric timings?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'hostel residents must return through the main gate by 7:00 pm and the hostel gate by 8:30 pm. biometric attendance is taken daily in your own block, and quiet hours run from 9:00 pm to 6:00 am.',
          },
          {
            type: 'table',
            headers: ['rule', 'timing'],
            rows: [
              ['main gate closes', '7:00 pm'],
              ['hostel gate closes', '8:30 pm'],
              ["men's biometric", '9:00 to 10:15 pm'],
              ["women's biometric", '8:30 to 9:45 pm'],
              ['quiet hours', '9:00 pm to 6:00 am'],
            ],
          },
          {
            type: 'paragraph',
            content:
              'a block notice can be newer than the hostel forms, so check your block notice if timings differ.',
          },
        ],
      },
      {
        id: 'outing-and-leave',
        heading: 'what are the outing and leave rules?',
        blocks: [
          {
            type: 'list',
            items: [
              'outings: one a day, up to 2 hours outside class time on class days, up to 4 hours on weekends and holidays, and never past the gate time.',
              'first years: shopping and outings start three months after joining and once the joint affidavit is handed in. for leave during those months, ask the warden first.',
              'home or local guardian leave: at most twice a month, with parent approval and permission before any night away.',
              'visitors: no day scholars, former students or visitors inside hostel blocks.',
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
              'every block has wi-fi, study spaces, laundry and round-the-clock security, and rooms come with a cot, chair, study table, lamp, bookshelf and cupboard. bring a mattress, pillow, bed sheets, bucket, mug, a cupboard lock and a room lock with a key for each roommate (shops nearby sell these).',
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
        text: ' (read on 31 december 2026). a block notice can be newer, so check it if times differ.',
      },
    ],
    tools: [{ label: 'mess menu', href: '/features/mess-menu' }],
    related: ['attendance', 'clubs', 'ffcs'],
  },
  {
    slug: 'clubs',
    title: 'VIT Vellore clubs and chapters',
    h1: 'clubs and chapters at VIT Vellore',
    summary:
      'technical, cultural, literary and sports groups, plus how registration works after quanta.',
    description:
      'technical, cultural, literary and sports clubs at VIT Vellore, how registration works after quanta and the main annual fests.',
    checked: '2026-12-31',
    picture: 'calendar',
    sections: [
      {
        id: 'joining-clubs',
        heading: 'when do club and chapter registrations open?',
        blocks: [
          {
            type: 'paragraph',
            content:
              'registrations usually open in january or february during the second semester, after the two quanta exhibitions (one for clubs and one for chapters). whether there is a limit on how many clubs and chapters you can join can change, so watch your VIT email inbox for updates.',
          },
        ],
      },
      {
        id: 'technical-clubs',
        heading: 'which technical clubs and chapters are at VIT Vellore?',
        blocks: [
          {
            type: 'list',
            items: [
              'ACM VIT chapter: hackathons, cryptic hunt, reverse coding, workshops and seminars.',
              'robovitics club: robot building, competitions and workshops.',
              'ADG (apple developers group): iOS and swift app development, workshops and hackathons.',
              'DSC / GDSC (google developer student club): web, app and cloud development, workshops and hackathons including women techies and devjams.',
              'mozilla firefox club: web technologies, open-source contributions and community workshops.',
              'TAG (technology and gaming): game design, game engines, coding competitions and gaming.',
              'alpha bio cell: synthetic biology, genetic engineering and bioinformatics.',
              'SABEST (students association of bio-engineering, science and technology): bioengineering, biotechnology and biomedical applications.',
              'dream merchants: entrepreneurship, startup workshops and business competitions.',
              "other technical groups: the AI and ML club, astronomy club, zero waste management and linux user's group.",
            ],
          },
        ],
      },
      {
        id: 'cultural-literary-sports',
        heading: 'which cultural, literary and sports clubs exist?',
        blocks: [
          {
            type: 'list',
            items: [
              'music, dance and drama: music club (all genres, monday music on greenos stage; there is no separate singing club), beat boxing club, SPIC MACAY (indian classical and folk music), dance club (classical, western, folk and contemporary teams including mirage) and drama club.',
              'speaking, quiz and media: debsoc (debate society), munsoc (model united nations), VIT anchoring club (campus events including riviera and gravitas), quiz club (DBQC), photography club, film society, pixelate, community radio and the comedy club.',
              'interest and service: bulls and bears (finance), rotaract club of VIT (community service), otaku club (anime, manga and cosplay), VIT spartans, VIT stellar (space, astronomy and science), TEDxVIT, heritage club, fine arts club and creativity club.',
              'literary associations: english, french, tamil, punjabi, hindi and marathi literary associations.',
              'sports clubs: cricket, football, basketball, tennis, badminton and cycling clubs.',
            ],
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
              'VIT Vellore holds two major annual fests: riviera, a 4-day cultural fest, and gravitas, a 3-day technical fest.',
          },
        ],
      },
    ],
    source: [
      {
        text: 'active clubs, chapters and enrollment limits change from year to year; confirm current openings in your VIT email inbox after quanta.',
      },
    ],
    tools: [
      { label: 'academic calendar', href: '/features/vtop/calendar' },
      { label: 'attendance calculator', href: '/features/vtop/attendance' },
    ],
    related: ['hostel-rules', 'attendance', 'ffcs'],
  },
]

export const getGuide = (slug: string) => GUIDES.find(guide => guide.slug === slug)
