# Dates and events

One file for each subject. All of them go into the knowledge base, and the ones marked `high` are also the fallback when search is down.

| File                   | Holds                                       |
| ---------------------- | ------------------------------------------- |
| `academic-calendar.ts` | Semester dates, registration, vacations     |
| `exam-schedule.ts`     | CAT and FAT dates                           |
| `working-saturdays.ts` | Saturdays that follow another day's classes |
| `holidays.ts`          | Holidays                                    |

Nothing here says what is current. The chat works that out from `keyDates`, `daysOff` and `terms` in `academic-calendar.ts` on every message (`termNow`), so add the new semester there when its circular comes out.

To change one, edit `content`, set `lastUpdated` and name the notice it came from. To add one, export a `ContextData` object and add it to the list in `index.ts`.

Then [sync the knowledge base](../../docs/campus-data.md#sync-the-knowledge-base). Until you do, the site keeps answering from the old text.
