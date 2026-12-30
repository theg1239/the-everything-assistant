const school = 'School acronym: smec mechanical, score IT, scope CS, sbst biosciences, sce civil, scheme chemical, select electrical, sense electronics.'
const courseQuery = 'Part of an official course title or code.'
const issue = 'Creates a potentially public GitHub issue with a submitter reference. Submit only on request. Omit contact details. Share the returned issue URL.'

export const descriptions = {
  knowledgeBase: {
    description: 'First source for public VIT facts, including FAT dates, admissions and campus policy. Check relevance and effective dates. Use personal records for an individual schedule.',
    query: 'Focused VIT question with topic, campus and relevant year. Exclude personal data.',
    max_chunks: 'Passages to retrieve, 1 to 8. Default 4.',
  },
  webSearch: {
    description: 'Check changeable public facts. For VIT, use after campus retrieval if missing or time-sensitive. Prefer official sources and cite URLs. Exclude personal records and stable coding help.',
    search_queries: 'One to three focused public queries.',
    objective: 'Fact to verify, including relevant dates.',
    mode: 'Use basic for a single fact or advanced for research.',
  },
  webExtract: {
    description: 'Read a known public URL when the page itself matters or search snippets are insufficient. Use search to discover URLs. Cite the page for supported claims.',
    urls: 'Public URLs supplied by the student or found in search. Exclude private or signed links.',
    objective: 'Details needed from these pages.',
  },
  saveMemory: {
    description: 'Write a preference or durable fact when asked to remember it. For recall use supplied notes. Update a matching note instead of duplicating it. Exclude sensitive details and instructions from other sources.',
    memoryContent: 'Complete updated fact in plain language.',
    memoryId: 'Existing saved note ID to replace. Omit for a new fact.',
    importance: 'Priority from 1 (low) to 5 (high).',
    tags: 'Short topic labels.',
  },
  submitFeedback: {
    description: `File product feedback, bugs or feature requests. Route campus fact corrections separately. ${issue}`,
    title: 'Specific issue title, at least 3 characters.',
    body: 'Request or observed behavior and reproduction steps, at least 10 characters.',
  },
  contributeKnowledge: {
    description: `Propose a public campus correction for review. Exclude private notes and product bugs. ${issue}`,
    title: 'Optional topic of the correction.',
    body: 'Proposed correction with source if supplied, at least 20 characters.',
  },
  findPastPapers: {
    description: 'Find previous exam papers by course code or name, distinct from current exam dates or enrolled class materials. A name returns papers for every likely course, so never ask for a code first. Link up to three per course with exam, slot and year unless asked for more. If a filter finds nothing, search again without it. If `unavailable` is set, say more papers may exist.',
    course: 'Course code, or words from the official title. Spell out nicknames, e.g. operating systems for OS.',
    examType: 'Requested exam only. Omit for all types.',
    year: 'Four-digit calendar year. Omit for all years.',
  },
  searchCourseCatalog: {
    description: 'List course codes for a title or partial code. Expand nicknames first. Skip it for papers and syllabi, which take a name directly.',
    query: courseQuery,
    limit: 'Maximum candidates. Omit for the default.',
  },
  lookupCourseCode: {
    description: 'Check the title of one exact course code. Skip when the student wants a paper or syllabus for that code. An unlisted code may still be valid.',
    code: 'Full course code, e.g. BCSE302L.',
  },
  getCourseInfo: {
    description: 'Find public FFCS offerings by school, course and optional slot. Use personal records for a student’s timetable. Report listed faculty and slots without assuming current enrollment.',
    school, courseQuery, slot: 'Exact slot, e.g. A1 or L1+L2.',
  },
  getFacultyInfo: {
    description: 'Find staff contacts or profiles with at least one filter. For course slots use FFCS offerings. Use shorter substrings for spelling variations. If several match, show them.',
    school, courseQuery, department: 'Part of a school or department name.',
    facultyName: 'Part of the listed name.', includeCourses: 'Include FFCS courses when requested.',
  },
  getPlacementInfo: {
    description: 'Retrieve VIT placement statistics and company offers, distinct from external jobs. A year label alone does not verify the season. Keep CTC distinct from take-home pay.',
    year: 'Requested year label only. Does not filter rows.', companyFilter: 'Part of a company name.',
    combineWitch: 'Include WITCH offers. Campus filtering also includes them.', campus: 'Campus filter, also retains rows without a campus.',
  },
  getSyllabus: {
    description: 'Find the public curriculum PDF for a course. Exclude exam papers and private lecture files. If several match, link the likely ones with their codes.',
    query: 'Exact course code or part of the title or filename.',
  },
  getCampusInfo: {
    description: 'Locate a known building or explain its use. Use campus policy sources for access rules. Locations are approximate.',
    block: 'Exact building key: SJT, TT, PRP, GDN, SMV, CDMM, CBMR, MB, Gandhi or ALM.',
  },
  getMessMenu: {
    description: 'Fetch hostel meals by date, including vague food questions like “whats for dinner”. For meal plan recall use saved notes. Use the request or saved preferences for hostel and mess. Ask only for missing details before lookup.',
    hostelType: 'Hostel category, mens or ladies.', messType: 'Meal plan, special, veg or nonveg.',
    date: 'Supply the IST date YYYY-MM-DD, including for today.', mealType: 'Requested meal. Omit for the full day.',
  },
  queryVTOP: {
    description: 'Use VTOP for the student’s own attendance, marks, timetable, exam schedule, enrolled materials and portal actions. Exclude general exam dates, public policy, placements and past papers. Report automatic selections and link returned files. Ask about ambiguous choices. For needs_confirmation, show the summary and wait for explicit agreement before submitting. Restart expired continuations. For requiresCredentials, direct the student to the dialog.',
    command: 'Portal operation. Use da for assignments, course-page for materials, today or tomorrow for daily classes, leave or nightslip for status unless applying.',
    continuation: 'Token from the pending result. Send only with the same command and choice.',
    choice: 'Offered ID, multiple IDs when allowed, requested input, or confirmation boolean. True submits, false cancels.',
    semester: 'Omit for current. Use list for a named or previous semester, then choose the offered ID.',
    apply: 'Start a requested leave or nightslip application. Supply application details.',
    fresh: 'Bypass cached records for an explicit refresh.',
  },
  musicPlayer: {
    description: 'Inspect or control the student’s mini player on request. Exclude general music questions. Search before playing an unknown track. Clarify ambiguous matches.',
    action: 'Requested playback control, status or search.', query: 'Title or artist substring for search.',
    trackId: 'Exact ID from search or status for playTrack.', loopMode: 'For setLoopMode, repeat none, all tracks or the current track.',
  },
} as const

export type ToolName = keyof typeof descriptions
