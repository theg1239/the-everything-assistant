# VTOP

VTOP is the university's portal. It has no public API, and it locks an account after repeated wrong passwords. The app reads it through a proxy that runs [cli-top](https://cli-top.acmvit.in), and it reads as rarely as a careful student would.

**Never test against the real portal.** `services/proxy-service` has a stand-in for it.

## Linking

A student gives their VTOP username and password in settings. `linkVtop` encrypts and saves them (`lib/vtop-credential-store.ts`). They are decrypted on the server for one call to the proxy and never go back to the browser.

If VTOP rejects the login, everything stops for that student until they link again.

## Two ways to read

**The sync** (`lib/campus/sync.ts`) keeps a copy of a student's records. Chat, hub and suggestions answer from that copy.

| Records                           | Read again after |
| --------------------------------- | ---------------- |
| Attendance, assignments, messages | 12 hours         |
| Marks, exams, leave               | 1 day            |
| Timetable, library dues           | 3 days           |
| CGPA, calendar, course pages      | 7 days           |
| Profile                           | 30 days          |

Opening the app starts at most one visit in three hours. Pressing refresh works once in ten minutes. The numbers are in `lib/campus/pace.ts`, and [ADR 0002](adr/0002-gentle-vtop.md) explains them. One visit reads everything that is due with one login, and each part is saved as it arrives.

**A task** (`lib/vtop-task.ts`) is for something the copy does not have: an older semester, a file, a leave request. It is one row in `vtop_tasks` that remembers what was asked and chosen, so it survives a closed tab or a restarted container.

## Tasks

| Tool           | For                                                                              |
| -------------- | -------------------------------------------------------------------------------- |
| `queryVTOP`    | Reading a record                                                                 |
| `getVTOPFiles` | Course files, assignment papers and syllabi, by course, teacher, module or topic |
| `requestVTOP`  | Starting a leave, night slip or facility request                                 |
| `continueVTOP` | Looking at a task again, or matching an answer to an open question               |

The model sees counts and a few matches. The card in the chat shows the full list, the form or the receipt, and talks to `/api/vtop/tasks` directly.

A request goes like this:

1. The form shows the options VTOP offers right now. Nothing is sent.
2. The student reviews it. A review older than ten minutes goes back to editing.
3. The student presses confirm. **Only that button can send.** The model cannot.
4. The task is claimed in the database, then sent once.
5. If the answer gets lost, the app reads the status. It never sends again. If it still cannot tell, it says so.

Files move from the proxy to private storage and open for 30 days. Tasks are kept for 60 days.

## Commands

`hub-capabilities.json` lists every VTOP command: its choices, its parameters, whether it writes, and how long the proxy may reuse a result. The app and the proxy both read this file.

To add a command:

1. Add it to `hub-capabilities.json`.
2. Teach the stand-in to answer it, in `services/proxy-service/test/fixtures/fake-cli-top.js`.
3. If it belongs in the saved copy, add a part in `lib/campus/types.ts`, a reader in `lib/campus/normalize.ts` and a pace in `lib/campus/pace.ts`.
4. Release the proxy first, then the app.

## The proxy

`services/proxy-service` runs in a container behind its own Worker. Its [readme](../services/proxy-service/README.md) has the API, and the [build notes](../services/proxy-service/session/README.md) list our patches to cli-top. [ADR 0014](adr/0014-vtop-proxy.md) has the reasons.

The app finds it through `VTOP_PROXY_URL` and proves itself with `VTOP_PROXY_API_KEY`, which must equal the proxy's `PROXY_API_KEY`.

## Tests

```bash
cd services/proxy-service && npm test
VTOP_TEST_DATABASE_URL='postgresql://root@127.0.0.1:26257/scratch?sslmode=disable' pnpm exec tsx --test tests/vtop-tasks.test.ts
```

The second one needs an empty database with the app's tables.
