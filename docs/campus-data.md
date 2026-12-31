# Campus data

What the assistant knows without asking VTOP. Answers are only as good as these files, and the assistant trusts them over its own memory.

## What to update, and when

| When                      | Update                                                                     |
| ------------------------- | -------------------------------------------------------------------------- |
| A circular comes out      | The matching file in `lib/data`, and its `lastUpdated`                     |
| A rule or a place changes | `lib/knowledge-base.ts`                                                    |
| Registration opens        | Course lists in `public/ffcs`, and the planner's dates in `/mgmt/switches` |
| New placement sheets      | `public/placements`                                                        |
| New courses or syllabi    | `lib/course-map.ts` and `public/syllabi.json`                              |
| Teachers join or leave    | `public/faculty.json`                                                      |

Then [sync the knowledge base](#sync-the-knowledge-base) and release. Menus and past papers are read live and need nothing.

## Dates and events

`lib/data` has one file each for the calendar, exams, holidays and working Saturdays. Which semester it is and what comes next is worked out from the calendar for every message. See its [readme](../lib/data/README.md).

- Copy dates from the official notice and name it in the text.
- Write full dates. "Next week" is wrong a week later.
- If a date is tentative, say so.

## Knowledge base

`lib/knowledge-base.ts` holds what changes slowly: rules, grading, hostels, places. Search works on pieces of up to 800 characters, each stored under the headings it came from (`scripts/knowledge-chunks.ts`). Give each subject its own heading, and use the words students use.

### Sync the knowledge base

The site searches rows in `vit_rag_chunks`, not the files. Nothing updates them by itself. From a clean checkout of a pushed commit, with `DATABASE_URL2` and `OPENAI_API_KEY` set:

```bash
pnpm exec tsx scripts/sync-rag.ts --confirm-sync prod
pnpm exec tsx --conditions=react-server scripts/query-knowledge.ts "when does the winter semester start"
```

It checks that your commit is the newest on that branch, makes all embeddings first and then swaps the rows in one step. Rows added by hand and from PDFs stay.

`pnpm seed:rag` is for a new, empty database. `--fresh` **deletes the whole table**, including rows added by hand. If the embedding model changes, every row must be made again.

## Student notes

What students say from experience is in `student_notes`, apart from the knowledge base. Each note comes from a forum thread that `services/deep-search` saved.

```bash
pnpm exec tsx scripts/sync-student-notes.ts --confirm-sync
```

It reads only threads that are new or have changed, and can be stopped and started again. Set `REDDIT_DATABASE`, `DATABASE_URL2` and `OPENAI_API_KEY`. [ADR 0015](adr/0015-student-notes.md) says what is kept and what is left out.

To take one thread out, delete its row in `student_threads`, which removes its notes, and its row in `reddit_posts`, or the next run reads it again.

When many notes say the same useful thing, write it into `lib/knowledge-base.ts` too, checked against the official rule and worded as what students say.

## Course lists

`public/ffcs` has one file per school and intake, with an index in `lists.json`. The sections come from VTOP.

```bash
pnpm exec tsx scripts/ffcs-data.mts <course lists folder> 'winter 2026-27'
```

It stops at a list it does not know rather than leave one out. Slot times are in `public/ffcs/schemas`.

## Syllabi, placements, faculty

- **Syllabi**: `{ code, title, file }`. The files are in public storage. The address is built in `lib/output-url.ts`.
- **Placements**: UTF-8 CSV files. Anyone can download them, so replace each registration number with a made up id first, the same one for the same student in every file, and leave out names and gender. The reader joins them, counts a repeated offer once and works out the figures (`lib/scrapers/placement-scraper.ts`).
- **Faculty**: schools, their departments, and each teacher's name, title and profile page.

## Past papers

`lib/papers/search.ts` asks our archive and two other sites at once, with five seconds each. If one does not answer, the result says which. Our archive is filled by the [papers portal](services.md#papers-portal).

`GET /api/public/papers/search?courseCode=BCSE302L` is open to anyone. `examType` and `year` narrow it down. A name that fits several courses returns those courses to choose from.

Files from the shared collection open through `/api/papers`, which reads the folder in `SHARED_PAPERS_FILES` and nothing else. Links saved in older chats are changed to it as they are read.

## Menus

`lib/scrapers/mess-menu-scraper.ts` reads the current menus and keeps them for an hour.
