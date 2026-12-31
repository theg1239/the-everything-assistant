# 0017 Found by search engines

## Decided

The public pages are written for what students at VIT Vellore type into Google: past papers by course, a CGPA and a relative grading calculator, attendance, the calendar, the mess menu, the planner, and short guides.

- **VIT is named on public pages only.** Nobody can find the pages without it. The app itself stays free of it. We never write "official" or "portal", and we do not go after searches such as "vtop login" or admissions, because those people want the university. We do not add disclaimers to the copy either.
- **What Google should read is in the server's HTML.** Course pages used to load their papers in the browser, so a crawler saw an empty page.
- **One page per course, and only when it has papers.** `lib/papers/courses.json` lists the courses that had papers when it was last made with `scripts/papers-index.mts`. The sitemap and the course list use it. The page itself always asks for the papers live, and tells search engines not to list it when there are none.
- **The subject pages are gone.** Each was a copy of one course page, so they now redirect to it.
- **The sitemap has no dates or priorities.** We don't know when a course page last changed, and a made-up date teaches Google to ignore the real ones.
- **Campus facts come from the knowledge base or the data files.** Dates on a page are worked out from the data and never typed.
