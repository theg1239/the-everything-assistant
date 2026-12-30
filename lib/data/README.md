# Dates and events

One file for each subject. All of them go into the knowledge base, and the ones marked `high` are also the fallback when search is down.

| File                   | Holds                                       |
| ---------------------- | ------------------------------------------- |
| `current-status.ts`    | Which semester it is and what comes next    |
| `academic-calendar.ts` | Semester dates, registration, vacations     |
| `exam-schedule.ts`     | CAT and FAT dates                           |
| `working-saturdays.ts` | Saturdays that follow another day's classes |
| `holidays.ts`          | Holidays                                    |
| `latest-events.ts`     | Events and recent notices                   |

To change one, edit `content`, set `lastUpdated` and name the notice it came from. To add one, export a `ContextData` object and add it to the list in `index.ts`.

Then [sync the knowledge base](../../docs/campus-data.md#sync-the-knowledge-base). Until you do, the site keeps answering from the old text.
