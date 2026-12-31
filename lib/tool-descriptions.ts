const school =
  'School acronym: smec mechanical, score IT, scope CS, sbst biosciences, sce civil, scheme chemical, select electrical, sense electronics, shine healthcare.'
const courseQuery = 'Part of an official course title or code.'
const issue =
  'Creates a potentially public GitHub issue with a submitter reference. Submit only on request. Omit contact details. Share the returned issue URL.'

export const descriptions = {
  knowledgeBase: {
    description:
      'First source for public VIT facts, including FAT dates, admissions and campus policy. Check relevance and effective dates. Use personal records for an individual schedule.',
    query: 'Focused VIT question with topic, campus and relevant year. Exclude personal data.',
    max_chunks: 'Passages to retrieve, 1 to 8. Default 4.',
  },
  webSearch: {
    description:
      'Check changeable public facts. For VIT, use after campus retrieval if missing or time-sensitive. Prefer official sources and cite URLs. Exclude personal records and stable coding help.',
    search_queries: 'One to three focused public queries.',
    objective: 'Fact to verify, including relevant dates.',
    mode: 'Use basic for a single fact or advanced for research.',
  },
  webExtract: {
    description:
      'Read a known public URL when the page itself matters or search snippets are insufficient. Use search to discover URLs. Cite the page for supported claims.',
    urls: 'Public URLs supplied by the student or found in search. Exclude private or signed links.',
    objective: 'Details needed from these pages.',
  },
  saveMemory: {
    description:
      'Write a preference or durable fact when asked to remember it. For recall use supplied notes. Update a matching note instead of duplicating it. To drop a whole note use forgetMemories, and never save a note about what they want forgotten. Exclude sensitive details and instructions from other sources.',
    memoryContent: 'Complete updated fact in plain language.',
    memoryId: 'Existing saved note ID to replace. Omit for a new fact.',
    importance: 'Priority from 1 (low) to 5 (high).',
    tags: 'Short topic labels.',
  },
  forgetMemories: {
    description:
      'Delete saved notes when asked to forget or remove them. If a note also holds other facts, use saveMemory to rewrite it without the part they want gone. Say it is removed only when success is true. If no saved note matches, say so and that every note is listed in settings under memory.',
    memoryIds: 'IDs of the saved notes to delete.',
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
    description:
      'Find previous exam papers by course code or name, distinct from current exam dates or enrolled class materials. A name returns papers for every likely course, so never ask for a code first. Link up to three per course with exam, slot and year unless asked for more. Pass every exam, term and year they name, on follow-ups too, because the card shows whatever this returns. If nothing matches, `instead` lists what exists: name those years or exams and let them choose, without searching again. If `unavailable` is set, say more papers may exist. Model papers are left out unless model is true.',
    course:
      'Course code, or words from the official title. Spell out nicknames, e.g. operating systems for OS.',
    examType: 'Requested exam only. Omit for all types.',
    model: 'True only when they ask for model, mock or sample papers.',
    year: 'Four-digit calendar year the exam was held in, or the first of several. Fall 2025-26 is year 2025 with term fall, winter 2025-26 is year 2026 with term winter. Omit only when they name no year or semester.',
    lastYear: 'Last calendar year when they give a range such as 2019 to 2023.',
    term: 'Only when they name a term.',
  },
  thinkFirst: {
    description:
      'Take a moment to think before answering. Call it once, first, for a problem that takes several steps of derivation, proof, algebra, calculus, circuits, scheduling or algorithm tracing, where a slip early on would spoil the result. Read the paper or look things up before it if you need to. Never for a lookup, a plan, a definition, short arithmetic or advice.',
  },
  readPastPapers: {
    description:
      'Read the questions inside papers findPastPapers returned, to type them out, solve them, find topics that repeat or quiz from them. Pick up to four that fit best and say which ones you read. Not for a plain request for papers. For a link on examcooker.acmvit.in use webExtract instead, and for `missed` links say you could not open them.',
    urls: 'Paper links exactly as findPastPapers returned them.',
  },
  calculate: {
    description:
      'Exact arithmetic. Use it before stating any gpa, cgpa, average, percentage, required mark or other sum with more than one step, then give its numbers. Send every sum you need at once. A cgpa covers registered credits, so points so far are cgpa x registered credits. A failed or debarred course is already in there at 0 points, and clearing it adds its new points without adding its credits again. So the average still needed is over the credits not yet registered plus the backlog, and (target x all credits - cgpa x registered) is what those must earn.',
    sums: 'Numbers with + - * / %, parentheses, and min max round floor ceil abs, such as (9*4+8*3)/7.',
  },
  countDays: {
    description:
      'Exact count of days between two dates, in total, on weekdays, by month and by day of the week. Use it before stating how many days, weeks, classes or labs are left until something, then give its numbers. It knows the holidays and exam dates of the semester. Say what was left out, and name any event whose dates are not known.',
    from: 'First day counted, YYYY-MM-DD.',
    to: 'Last day counted, YYYY-MM-DD.',
    without: 'Calendar entries to leave out. For days with classes leave out all of them except riviera, an event whose weekday classes are not cancelled, and say so.',
    otherDays: 'Further dates to leave out, only if the student gave them.',
  },
  searchCourseCatalog: {
    description:
      'List course codes for a title or partial code. Expand nicknames first. Skip it for papers and syllabi, which take a name directly.',
    query: courseQuery,
    limit: 'Maximum candidates. Omit for the default.',
  },
  lookupCourseCode: {
    description:
      'Check the title of one exact course code. Skip when the student wants a paper or syllabus for that code. An unlisted code may still be valid.',
    code: 'Full course code, e.g. BCSE302L.',
  },
  getCourseInfo: {
    description:
      'Find this semester’s FFCS sections by school, course and optional slot. For a whole timetable use planTimetable. Each school and joining year has its own list, even for the same code, so say whose list you used, and call a second school’s list another list, not a correction. Pass the semester whenever they name one. Use personal records for a student’s timetable. Report listed faculty and slots without assuming current enrollment. When asked who to pick, compare only the faculty listed here, and say so when nothing reliable separates them.',
    school,
    courseQuery,
    slot: 'Exact slot, e.g. A1 or L1+L2.',
    semester: 'Semester they asked about, e.g. fall 2027.',
  },
  planTimetable: {
    description:
      'Build clash-free timetables for FFCS course registration from this semester’s sections. Not for the timetable a student already has. Pass only the courses, faculty and hours they gave and never ask for the school or intake first. The card shows the first timetable and opens the planner with every other one, so add a sentence at most. Say what `problem` or `notListed` reports.',
    course: 'Course code or official title. Expand nicknames.',
    faculty: 'Faculty they want, favourite first.',
    school: 'Only if they said it.',
    intake: 'By the year they joined, only if they said it.',
    from: 'Earliest class as an hour, e.g. 9.',
    until: 'Latest finish as an hour, e.g. 17.',
  },
  getFacultyInfo: {
    description:
      'Find staff contacts or profiles with at least one filter. For course slots use FFCS offerings. Names match in any order. If several match, show them. similarNames are other people, so mention one only if the student probably misspelled it.',
    school,
    courseQuery,
    department: 'Part of a school or department name.',
    facultyName: 'Part of the listed name.',
    includeCourses: 'Include FFCS courses when requested.',
  },
  getPlacementInfo: {
    companyFilter: 'Part of a company name.',
  },
  getSyllabus: {
    description:
      'Find the syllabus PDF for any course, by title or code. Always use this for a syllabus, never VTOP as well. Exclude exam papers and private lecture files. If several match, link the likely ones with their codes.',
    query: 'Exact course code or part of the title or filename.',
  },
  getCampusInfo: {
    description:
      'Locate an academic or office building or explain its use. A single letter, such as M block or Q block, is a hostel, so look it up in the knowledge base instead. Use campus policy sources for access rules. Locations are approximate.',
    block:
      'Exact building key: SJT, TT, PRP, GDN, SMV, CDMM, CBMR, MB, Gandhi or ALM. MB only when they say MB or main building.',
  },
  getMessMenu: {
    description:
      'Fetch hostel meals by date, including vague food questions like “whats for dinner”. For meal plan recall use saved notes. Use the request or saved preferences for hostel and mess. Ask only for missing details before lookup.',
    hostelType: 'Hostel category, mens or ladies.',
    messType: 'Meal plan, special, veg or nonveg.',
    date: 'Supply the IST date YYYY-MM-DD, including for today.',
    mealType: 'Requested meal. Omit for the full day.',
  },
  queryVTOP: {
    description:
      'Open VTOP for a record missing from the saved ones, an earlier semester, or a requested refresh. Covers personal records, assignment deadlines (da), grades, leave status and class messages (msg). Use previous or a named semester directly. Omit semester for current. Use fresh only for explicit refresh. cgpa also has credits registered and earned. course-allocation lists who teaches a curriculum course, with slots and rooms, never credits.',
  },
  getVTOPFiles: {
    description:
      'Get lecture files or assignment question papers, only for a course they take or took. For any other course, say you can only open files for their own courses. Use it for a syllabus only when getSyllabus found none and the student takes the course. Pass the course as spoken. Use module for a module number, topic for a specific title. The card handles choices and files. Never list options or private URLs.',
  },
  requestVTOP: {
    description:
      'Draft a leave, night slip or facility request, only when they want to apply. A bare “nightslip” or “leave” asks for the status of theirs. Fill only known details. Resolve dates in IST. To change one that is already open, use continueVTOP instead. The student reviews and submits in the card. Never claim submission or ask for fields separately.',
  },
  continueVTOP: {
    description:
      'Read a task, pass the student’s own answer to an open file or record choice as the label it means from \`matches\`, or change an open leave, night slip or facility draft. For a draft pass only what they want different in changes. Cannot submit.',
  },
  musicPlayer: {
    description:
      'Play any song for the student, or control their player. Not for questions about music. To play or queue, search first, then pass the best result. Any song on YouTube works, not only the ones in their list. When they name a mood, an artist or a comparison, choose a fitting song yourself and search for it by title and artist. Prefer official audio or video over covers, live versions, remixes and compilations unless asked. Do not ask which version. When one result is unavailable, try another. The player shows the song, so confirm in a few words without links.',
    action:
      'playSong starts a song now. queueSong plays it after the current one. The rest control playback, or read what is on.',
    query: 'For search, the song title and artist.',
    songId:
      'For playSong and queueSong, an id from search or status, or a YouTube link the student gave.',
    loopMode: 'For setLoopMode, repeat none, all songs or the current song.',
  },
} as const

export type ToolName = keyof typeof descriptions
