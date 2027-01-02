# 0002 How often the app opens VTOP

## Why

VTOP is the university's own portal. It locks an account after repeated wrong passwords, and a flood of reads looks like abuse. The app should look like a student who checks now and then.

## Decided

**Pace** (`lib/campus/pace.ts`)

- Nothing is read again while it is still likely to be right.
- Opening the app never starts a second visit within three hours, unless a record was never read at all. Pressing refresh reads at most once every ten minutes, or three when the last visit left a part unread. When a student asks the chat for a fresh copy, the ten minutes count from when that record was read, not from the last visit for something else.
- A question about something never read, or too old to trust, is read at once even if VTOP was just opened for something else. If that same read just failed, it waits three minutes and says so, or shows the older record with its time.
- A question waits at most eight seconds for a record we already hold an older copy of. Then the older copy answers with the time it was read, and the visit goes on for up to twelve seconds to save the new one, so a page that hangs does not hold up the next question. When they ask for a fresh read it waits at most thirty. With no copy, the answer waits. After ten, or halfway if that is sooner, the chat says it is still waiting (`lib/campus/query.ts`).
- One page that does not open is not VTOP being down. The older copy is shown with its time, and the chat says other records may still work.
- The first page after signing in sometimes gets no answer at all, while the next one opens in two seconds. It was the library page once and the leave page the next time. A page with no answer after five seconds is reloaded on a new connection, and once more after ten, the way a student refreshes a stuck tab. The sign in itself and anything that submits a request are never sent again (`session/08-reload-silent-pages.patch`).
- VTOP picks between its own picture and Google's check each time the login page opens. In 22 opens, 15 showed the picture. cli-top can only answer the picture, and it used to give up after three tries of seven pages each. That failed about one sign in in thirty without the password ever being sent. Now it refreshes just the login page, up to 12 times (`session/09-quick-sign-in.patch`).
- Pages are opened one at a time with a tenth to a fifth of a second between them. Redirects are followed at once, like a browser does. The pause used to be longer and came before redirects too, and was most of the time a sign in took. Fewer pages is what keeps us gentle: a sign in starts at the page with the login button, and the error page is opened only when VTOP did not send us on to the home page.
- cli-top uploads exam and assignment dates to its own calendar server. Our build does not. Nobody uses that link here, the dates are the student's, and when the server is down every read waited 45 seconds for it (`session/07-no-calendar-upload.patch`).
- The chat is told which saved records are out of date, so it reads those again only when a question is about them. Files for a course the student does not take are refused without a visit. The `matching` model decides whether a name means one of their courses.
- A sync reads the records that failed last time after the others, so a page that hangs costs only itself.
- A question that needs VTOP reads that record first and answers. The same sign in then reads whatever else is due (`lib/campus/query.ts`), so the next question needs no visit. It stops after 25 seconds, because a Worker gets about 30 once the reply ends. What it did not reach is not marked as failed.
- `visitedAt` counts every visit, whatever came of it. Linking again resets it, so the first sync after linking does not wait.
- The sync decides what it needs before it claims the login (`lib/campus/sync.ts`). If nothing is needed, nobody signs in.

**One visit at a time** (`lib/campus/login.ts`)

- Everything done while holding the login shares one VTOP session, so reading several course pages signs in once. The proxy keeps that login for the next question too ([ADR 0014](0014-vtop-proxy.md)).
- The claim is a single atomic statement, so two tabs or an overnight run cannot sign in twice, even for a student who never synced.
- Whoever asks second waits for the first. Writes check the claim again, so a new link or a takeover wins.

**A refused password stops everything**

- `CampusSync.pausedAt` is set when VTOP rejects the login. Nothing tries again until the student links again.

**Course pages are read overnight** (`lib/campus/lectures.ts`)

- Two a night at most, retries included, and each page once a week. Opening the app never reads them, and a page that is not ready yet is not a reason to sync.
- A subject with no listing is normal. An ambiguous match is left alone and keeps the previous rows.
- The first hub page waits for the records it would otherwise have to guess.

**Reading what comes back** (`lib/campus/normalize.ts`)

- The interactive calendar and the holiday list are different commands and never share a row in `vtop_snapshots`.
- VTOP rounds attendance up to the next whole percent, seen in all 45 saved records checked, so above 74% shows as 75% and counts as enough. The calculator, the chat card, the hub and the saved numbers share `lib/campus/attendance.ts`.
- Classes left up to the last theory class are counted in code from the timetable, without holidays and CAT weeks (`lib/campus/facts.ts`). The hub's writer once counted them itself and missed four holidays. Labs are not counted, because the calendar has no last lab day.
- Dates in a request are checked before VTOP is asked, so a day that has passed costs no visit.
- A lab is two class hours, so what can be missed is counted in whole labs. Theory and lab share a name and each needs its own 75%.
- "Nothing there yet" is an answer, not a failure.
- Each streamed line is saved as it arrives. A broken line leaves only its own part pending.

**Tasks**

- Grades are kept under the real name of the semester. "Previous" means another one next term, so it is never a name to look up by.
- VTOP lists semesters oldest first, and the last one is the running one. Attendance picked from any other is finished, so its card leaves out what a missed class would do.
- The portal client names each file by module, title and a code. The card shows the title, with the module, type and size under it (`lib/file-name.ts`). The download keeps the full name.
- Only a real read starts the clock on a result. Using it again does not make it newer (`lib/vtop-task.ts`).

**In the proxy**

- One run at a time per student, because logins for one account race each other. More requests wait in line (`services/proxy-service/src/scheduler.js`).
- A card keeps each list VTOP showed it. Changing the course or teacher opens that saved list, so VTOP is asked only once something is picked. Stopping or cancelling a change brings back the files that were there before (`lib/vtop-task.ts`).

## What follows

Test against the stand in at `services/proxy-service/test/fixtures/fake-cli-top.js`, not the real portal.
