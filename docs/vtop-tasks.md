# VTOP tasks

A student asks for a record, a file or a request. The Worker owns a short task id scoped to the signed-in user. It saves intent and named choices so a replacement container can replay reads. The model gets counts and a few matches. The card gets the list, fields or receipt. Credentials come from the campus login lease on each turn.

The proxy accepts listing on /vtop. A listing stops even at a single option and cannot supply a download selection or a write. The Worker resolves each table by name. A private child keyed by credentials and task can serve multiple calls. It takes credentials over stdin and reuses cli-top's normal login and command capture. A stock binary still runs once per call. /sync keeps its batch protocol.

A form gathers the portal's choices before review. A student action claims exactly one saved revision before sending a write. An interrupted claim permits readback only. A missing receipt is inconclusive unless VTOP explicitly refused. Files move to private student storage while the proxy still has them.

Verify against local fixtures only. Count actual child logins separately from turns and model input. Compare identical tasks on the same machine. A simulated portal cannot predict production latency or verify portal markup.

## Interfaces

- `queryVTOP` reads records. `getVTOPFiles` takes a course, optional semester, faculty, module or topic. `requestVTOP` starts a draft. `continueVTOP` reads the task or matches a student answer to an open selection. None can approve.
- The signed-in card reads `GET /api/vtop/tasks?id=…`. A same-origin JSON POST with `taskId`, `revision` and `event` changes it. Replies stream progress and a final card as NDJSON. Only the confirm button sends `submit`. The event carries no replacement fields. A stale revision returns the latest card. A review older than ten minutes returns to editing.
- A conditional database update claims a submission before any portal write. After that, even a lost response permits only a status check. A crash between the claim and transmission may leave the result unknown. The portal offers no idempotency key. A separate task is protected by a fresh duplicate check against portal history.
- `lib/vtop-session.ts` exports `listVtopLectures(userId, signal?)` and `readVtopDocument(userId, request)`. They reuse the campus lease, timetable filters and existing document reader. The list returns lectures and unresolved course codes. The existing nightly rotation and streaming sync keep their current callers.
- The proxy accepts `listing`, `form`, `sessionId` and `?stream=1` on `/vtop`. The old `/vtop/continue` API and MCP tools remain available for their existing clients. There is no legacy course-page HTTP endpoint. The [build notes](../services/proxy-service/session/README.md) cover the pinned source, patches and licence.

## Operations

Apply the Prisma schema including `vtop_tasks` before starting the new app. Tasks expire after 60 days. An expired row is removed on the student's next new task. A restarted child replays named choices against current listings. Missing or ambiguous matches return to the picker. An expired review cannot grant approval.

Private uploads use the same student-scoped key and reader as chat attachments. Access ends after 30 days. An expired read also deletes the object. Unopened objects need a separate storage cleanup policy for physical deletion. The card can fetch again while its task is retained. Once the task itself expires, ask for the document again.

## Offline check

Use a throwaway local CockroachDB with the project schema and a URL of the form `postgresql://root@127.0.0.1:PORT/defaultdb?sslmode=disable`. Install both the app and proxy dependencies. Keep the base commit `74f3d94` available locally for the comparison.

```sh
VTOP_TEST_DATABASE_URL="$DATABASE_URL" pnpm exec tsx --test tests/vtop-tasks.test.ts
VTOP_TEST_DATABASE_URL="$DATABASE_URL" pnpm exec tsx evals/vtop-flow.ts
```

The comparison uses the AI SDK mock model, the original auto-selection loop, the two HTTP proxies, fake CLI processes, a 100 ms login delay, a disposable database and a replacement upload sink. A question is a blocking form, confirmation or choice. Calls count the scripted initial tool call, any selection decisions and a reply. Tokens count the serialized VTOP schemas, request and tool exchange once using o200k_base. They exclude unrelated system instructions and provider overhead. The old model is scripted to choose correctly whenever possible. Timing includes local process startup and excludes human think time.

For an optional paid intent check append `--real MODEL` with OPENAI_API_KEY supplied by the caller. Only the new tool selection uses that provider. The portal, approvals, decision fixtures and reply remain local.

### Local run on 30 December 2026

| Request | Logins | Seconds | Questions | Model calls | Context tokens |
| --- | --- | --- | --- | --- | --- |
| Module 3, known faculty | 4 → 1 | 2.253 → 0.897 | 0 → 0 | 5 → 2 | 2319 → 1122 |
| DA1 by course name | 3 → 1 | 1.239 → 0.671 | 0 → 0 | 4 → 2 | 1816 → 1103 |
| Home town leave, dates and times missing | 5 → 1 | 1.938 → 1.088 | 5 → 2 | 2 → 2 | 4798 → 1103 |
| Previous semester marks | 2 → 1 | 0.806 → 0.324 | 0 → 0 | 3 → 2 | 1398 → 1138 |

All four scripted choices matched the expected results. The new leave run checked that the fake portal had no submission before the student confirmed. The old flow asked for approval before it had the dates and times. The new flow showed a form, then the final review. These are individual local timings and vary with machine load.
