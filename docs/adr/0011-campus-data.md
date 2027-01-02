# 0011 Papers, courses, menus and the planner

## Decided

**Course names** (`lib/course-map.ts`)

- The catalogue is plain data with exact lookups. Nicknames are not expanded in code. The model does that and passes the official words.
- Search takes words in any order, closest title first and labs last unless asked for. Spelling slips count only when nothing matches as typed. A code beside a title settles it.

**Past papers** (`lib/papers`)

- When a student names a course, the `matching` model reads the whole catalogue and picks every course they could mean (`lib/papers/courses.ts`). Comparing words missed DBMS, AWS and mistyped codes. A code that is in the catalogue, or that has papers, is used as it is. If the model does not answer, the words are compared.
- A code that is in no list returns the closest courses and no papers. The assistant then searches for the one the chat is about or asks. A card full of another subject's papers looked like an answer.
- A source is asked about several codes and titles at once. If some go unanswered, the rest are kept and the source is still named as incomplete.
- A title is looked up by the codes it matches as well as its words. The collections spell titles differently, so words alone missed most papers for some courses.
- ExamCooker says the course, exam, year, term, slot and campus of each paper itself, so its titles are read only when it left the course out, or for the academic year, since a winter paper is often filed under the year its session began (`lib/scrapers/examcooker.ts`). A paper that comes with answers says so on its card.
- A model paper is never counted as a past paper (`lib/scrapers/exam-type.ts`). Chat finds one only when the student asks for model papers, and the public page lists them in a group of their own, and a paper whose exam nobody recorded is not given the one asked for.
- A collection may file a paper under a whole academic year. A search for 2025 finds the winter of 2024-25 and not its fall (`lib/papers/held-in.ts`). When the term is unknown, either year finds it. A year that has not come yet, or a number inside a course code, is not a year. The year menu on a card follows the same rule.
- The public page and the chat give the same count, without model papers, and the same course name from the catalogue.
- A range of years opens the card on all years.
- The model often searches twice, once for an exam and once without. Results for the same course become one card that opens on the exam or year asked for (`lib/papers/merge.ts`). When a later search names fewer courses, the card keeps only those courses, with what every search found for them.
- Two collections often hold the same exam. Papers with the same course, exam, year, slot, term and campus count once, from the collection that has answers (`lib/papers/same-paper.ts`). Two papers from one collection both stay, since they can be different sets.
- The model sees up to 20 papers of the main course, taken in turn from each exam (`lib/papers/spread.ts`). It used to see the newest five once a second code matched, and answered about papers it had not been shown.
- `readDocuments` hands up to four papers or syllabi to the chat model as files (`lib/papers/documents-tool.ts`). It opens our own papers, the known file hosts and the PDF files this student fetched from VTOP or uploaded. It refuses anything that is not a PDF or is over 12 MB, and says why each file could not be read. The chat keeps only the links. The files opened last are opened again for later questions, and older ones are closed.
- A search for a year, term or exam never answers with others. When nothing matches, the result lists what does exist, and the student chooses (`paperKinds` in `lib/papers/held-in.ts`).
- All sources are searched at once. One that fails is named and the others still answer.
- People often leave out the last letter of a code, so `BCSE302` finds `BCSE302L`.
- In the hub the exam is picked from buttons and the typed words go to the search as they are. No code reads an exam or a year out of them (`components/hub/finder.tsx`).
- Our own uploads are stored as `CAT-1`, callers send `cat1`. Labels are compared by letters and digits.
- The public search accepts a code or a title. If several courses match it returns them and asks for one.
- A paper names its campus only when it is not this one.
- The shared collection's addresses are settings, and its files are served from our own address (`lib/papers/files.ts`). The setting is a fixed folder and only PDF names are accepted, so the route cannot be used to fetch anything else.

**Calendar** (`lib/data/academic-calendar.ts`)

- Terms start on the dates in the circulars. The list ends where the next date is only tentative. The tentative dates are given to the chat apart, with that word.
- Days left are counted in code (`countDays`). The model counted the same range four ways. The study hub counts with the same tool.
- `semesterDates` is the one list of dates, holidays included. The study hub once got a shorter list without them and said students could miss more classes than they could.
- How many classes can be missed is worked out from classes held so far, and says so. An earlier semester shows only what was attended.

**Menus** (`lib/scrapers/mess-menu-scraper.ts`)

- Menus change at most daily and are kept for an hour. A mess that cannot be reached is left out. One whose month is not published yet is kept as empty, so the page can say the menu isn't out yet and not that it failed.
- With less than a week of menus left, a dish is looked for in everything that is out, so the end of a month does not hide it.

**Placements** (`lib/scrapers/placement-scraper.ts`)

- The same offer can appear in several monthly files and is counted once.
- One file has no dates, so it is used only when no year was asked for.
- The files are UTF-8 with ordinary spaces. Convert a new sheet before adding it.
- Numbers can be asked for one branch, by the letters in the registration number. Without a branch the reply must not pass the overall average off as one branch's. Most rows have no campus. A search for one campus keeps them, and the card says how many there are.
- The model reads the counts directly. A second model used to rewrite them first, which only cost time.

**Fees and admission** (`lib/knowledge-base.ts`)

- Every campus fact needs a source: an official page, a circular, the regulations or a student's own VTOP record. A fact without one is removed, not softened. Member counts, partner universities and the best club were in the file for a year with nothing behind them. Where practice differs from the printed rule, such as OD, the practice is stated once someone on campus confirms it.
- What only students have told us, such as the shuttle price, says so. When a gate time is different in practice, the official time comes first.
- Advice from seniors is kept too, such as whether a club is worth the time, because no official page will say it. It sits in its own section, is given as an opinion, and never names one club as good or bad.
- Figures come from the official pages and circulars, with their year. A figure nobody published, such as a closing rank for a category, is said to be unpublished.
- Grades, passing, attendance, backlogs and credits come from the academic regulations. The full text of the current version is embedded section by section (`scripts/sync-regulations.ts`), and a new version replaces the old one. Two copies of version 5.0 exist and they differ, for example 18 or 20 credits for a minor. The one on `vit.ac.in/academic-regulations` is used, because this campus publishes it. Where a curriculum asks for more than the regulations, both numbers are given. The summary in the file names the rules that were different in version 4.0, for students who joined before 2025-26.

**Sections**

- Section lists exist for one semester at a time. The tool's description names it, so the model can say another one is not out.

**Faculty**

- The directory and the class lists write the same name differently. Titles and capitals are ignored when joining them.

**Planner** (`lib/planner`)

- `scripts/ffcs-data.mts` reads the lists as syntax and stops at anything it does not expect. Some files export their list under another name, so a file with one export uses it.
- Flattened lists are shared between requests. Callers must not change them.
- Theory in the morning goes with a lab in the afternoon, and the other way round. A lab can still overlap its own theory, so that is checked.
- The week is stored as bits of ten minutes, and two slots clash when their bits meet.
- The course with the fewest choices goes first, so dead ends show early. With thousands of answers the search stops, so it starts among the wanted faculty.
- When nothing fits it gives the smallest reason. When a student does not say which list is theirs, the one that knows most of their courses is used.
- A plan lives in the part of the link after `#`, which browsers do not send. A plan somebody sent stays apart until it is taken.

**Knowledge search**

- The same question gives the same vector, so vectors are reused between requests.
- The rows have a vector index. It made a search about three times faster and almost five times cheaper, and 20 fixed questions gave the same results.
- A model change means a new corpus. Vectors from two models cannot be compared.

**Syllabi** (`lib/syllabi.ts`)

- Each entry in `public/syllabi.json` has a code, a title and a file name. Nothing is guessed from the file name.
