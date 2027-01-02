# 0017 Found by search engines

## Decided

The public pages are written for what students at VIT Vellore type into Google: past papers by course, a CGPA and a relative grading calculator, attendance, the calendar, the mess menu, the planner, and short guides.

- **VIT is named on public pages only.** Nobody can find the pages without it. The app itself stays free of it. We never write "official" or "portal", and we do not go after "vtop login" or how to apply, because those people want the university. Fees and placements are in, because the university puts them in PDFs and pictures that are hard to find and read. We do not add disclaimers to the copy either.
- **What Google should read is in the server's HTML.** Course pages used to load their papers in the browser, so a crawler saw an empty page.
- **One page per course, and only when it has papers.** `lib/papers/courses.json` lists the courses that had papers when it was last made with `scripts/papers-index.mts`. The sitemap and the course list use it. The page itself always asks for the papers live.
- **A course page is listed from its third paper.** Google counts many near-empty pages against a site, and one or two papers is little more than a title. Smaller pages stay open to students and linked from the course list, say "noindex", and are left out of the sitemap. The page counts its papers live, so it is listed again by itself. When a source does not answer, the count in `lib/papers/courses.json` is used, so a bad minute does not drop a page.
- **Courses that share a name link to each other and are not merged.** The same name can be taught from a different syllabus under another code.
- **We do not fill course pages with written text.** Google names pages generated in bulk without adding value as spam. A page shows its papers, and nothing made up to look longer.
- **The subject pages are gone.** Each was a copy of one course page, so they now redirect to it.
- **The sitemap has no priorities, and only real dates.** Each guide says when its facts were last checked. A course page gives the day its newest paper was added. ExamCooker and our archive store that day, and the shared collection's record ids hold it. A page without a real date has none, because a made-up date teaches Google to ignore the others.
- **Every page names its own address.** The layout used to say that every page was a copy of the home page. A new public page needs a `path` in `linkPreview`.
- **Private pages say "noindex" themselves.** Blocking them in `robots.txt` would stop Google from reading that. Only `/api/` and the room socket are blocked there.
- **Structured data says only what the page shows.** The sign-in page, chats, hubs, shared chats and rooms are never listed.
- **Campus facts come from the knowledge base or the data files.** Dates on a page are worked out from the data and never typed.
- **When an official chart contradicts itself, we use its raw numbers and say so.** The 2025-26 placement chart prints a share that its own counts do not give.
- **Prices and counts in a guide's tables must be in the knowledge base too.** `tests/guides.test.ts` checks it, so a page and the chat cannot disagree.
- **Each guide has its own link picture.** Hostel rules used to be shared with a picture that said "mess menu".
- **Bing hears about new pages from us.** `scripts/index-now.mjs` sends the sitemap's addresses to IndexNow. The key is a public file, because that is how it proves the site is ours.
