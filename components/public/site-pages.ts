export type SitePage = readonly [name: string, href: string]

export const mainPages: readonly SitePage[] = [
  ['past papers', '/features/past-papers'],
  ['mess menu', '/features/mess-menu'],
  ['calendar', '/features/vtop/calendar'],
  ['attendance', '/features/vtop/attendance'],
  ['CGPA', '/features/vtop/grades'],
  ['guides', '/guides'],
]

export const sections: readonly { name: string; pages: readonly SitePage[] }[] = [
  {
    name: 'tools',
    pages: [
      ['past papers', '/features/past-papers'],
      ['mess menu', '/features/mess-menu'],
      ['academic calendar', '/features/vtop/calendar'],
      ['attendance calculator', '/features/vtop/attendance'],
      ['CGPA calculator', '/features/vtop/grades'],
      ['relative grading', '/features/vtop/relative-grading'],
      ['slot timings', '/features/vtop/timetable'],
      ['course planner', '/planner'],
    ],
  },
  {
    name: 'guides',
    pages: [
      ['grading system', '/guides/grading'],
      ['CAT and FAT', '/guides/exams'],
      ['attendance rules', '/guides/attendance'],
      ['backlogs and re-FAT', '/guides/backlogs'],
      ['FFCS', '/guides/ffcs'],
      ['minor and honours', '/guides/minor-and-honours'],
      ['placements', '/guides/placements'],
      ['B.Tech fees', '/guides/fees'],
      ['hostel fees', '/guides/hostel-fees'],
      ['hostel rules', '/guides/hostel-rules'],
      ['clubs', '/guides/clubs'],
      ['Riviera 2027', '/guides/riviera'],
    ],
  },
  {
    name: 'more',
    pages: [
      ['all tools', '/features'],
      ['all guides', '/guides'],
      ['VTOP in chat', '/features/vtop'],
      ['updates', '/updates'],
      ['terms', '/guidelines/terms'],
      ['privacy', '/guidelines/privacy'],
    ],
  },
]
