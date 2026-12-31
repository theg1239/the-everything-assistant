# 0007 Pages and letters written overnight

## Why

The hub should say what matters to one student today. Fixed sections cannot, so a model writes the page. A page written at night still has to be right in the evening.

## Decided

**A page is a document** (`lib/campus/types.ts`, `lib/pages/page.ts`)

- Markdown, answer parts, facts and sketches. Nothing around it decides what it may talk about.
- When a record behind a page is gone, the sentences and rows that use it are left out, and one line offers to read it (`knownText` in `lib/pages/page.ts`). While the first records are being read, it says so instead.
- Numbers that change are written as `{os_percent}` and filled in when the page is shown. Formulas use the same names. Values are data and never act as markup.
- Rewriting adds a version, so any version can come back. `today` is the daily page. Pages a student keeps have a stable id.
- What a student ticked or set is stored apart from the text. If they answered while the page was being rewritten, the answers stay. A tick belongs to the words of its task, so the writer lists the tasks it only reworded and their ticks move along (`renameTicks` in `lib/dream/marks.ts`). A task that means something else starts empty.

**What is checked** (`lib/dream/check.ts`)

- Facts must exist and the page must run. How it reads is up to the writer.
- A changing number typed by hand is refused, even if it appears nowhere in the records.
- A letter is read hours later, so it uses dates, not "in 4 days 2 hr".
- Code checks only what is exact: names of facts, formulas, links, images and HTML. Whether a claim, note or sentence is right is the reviewing model's decision, never a word list.
- The letter is the whole day, not one problem. It used to be held to one subject and 60 words, so a night with low attendance left out two assignments. The reviewer now lists what the student needs and the letter leaves out, and that earns one more try.
- The writer knows when the letter is read. In the afternoon it is about tonight and tomorrow.
- A letter also gives something that is not in the records, such as the forecast, an event or an idea from a course. The writer picks it. Web searches are still built from the course name and one of three topics, so nothing personal can reach a search engine. The campus question goes only to our own knowledge base, and the forecast is for a fixed place.
- A run stops at a limit of tokens the model has not seen before. Repeated input comes from the provider's cache, and counting it threw good pages away after one correction. A review does not use up a step.
- Unclear wording gets one more try and never costs the student the page (`lib/dream/agent.ts`).

**Honest about dates**

- Dates on course pages are upload dates, often copied from last year. Outside the calendar, or when many rows share one, the order is kept and the date is dropped. Rows are counted before duplicates are removed, since four equal rows still mean a bulk upload.
- An optional lookup that failed is left out of the "updated" list.
- A night when VTOP does not answer still gets a page. The refresh is tried once more 45 minutes before the letter. If that fails too, the page is written from saved records, but only when some were read in the last three days, and the writer is told which day each old record is from (`outOfDate` in `lib/dream/context.ts`). A rejected login is never tried twice, because it pauses the person's updates.

**Who gets one** (`lib/dream/activity.ts`)

- Only people who opened the hub signed in or pressed something. Mail scanners do not count.
- `evals/dream.ts` keeps what a run was given and every step, so it can be graded. A real night keeps only what it wrote.
- A letter held back by a limit or a switch is `unsent`. Only one that was handed over without a clear answer is `uncertain`.
- A memory the run replaces is retired, not deleted, and can be undone.

**What the chat knows** (`lib/campus/brief.ts`, `lib/campus/home.ts`)

- Saved records go into the chat, so it rarely needs VTOP. A course code is used only when the title matches exactly.
- The model writes the questions on the home screen from the same records, the calendar and the hour. They are kept for three hours, or until new records arrive. If that fails, four plain ones show.
- A lookup that needs the student's login shows the link prompt, not a formatted error.

**Time**

- Campus days are India time, which has no daylight saving. Prisma stores times without a zone, so SQL that builds JSON adds the UTC suffix.
- Daily settings are merged one level deeper, because the database's own merge is shallow.
