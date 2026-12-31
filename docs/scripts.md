# Scripts and evals

Run from the repository root. `tsx` means `node_modules/.bin/tsx`.

| Command                                                                                     | What it does                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node scripts/comments.mjs`                                                                 | Fails when a file has more comments than `scripts/comments.json` allows. Part of `pnpm lint`                                                                                    |
| `node scripts/comments.mjs list [paths]`                                                    | Lists comments as `file:line text`                                                                                                                                              |
| `node scripts/comments.mjs delete <paths or file:line>`                                     | Deletes comments and leaves the code as it was                                                                                                                                  |
| `node scripts/comments.mjs lower`                                                           | Lowers the allowed counts to what is left. It never raises one                                                                                                                  |
| `CHROME=/path/to/playwright-core tsx scripts/link-previews.mts`                             | Draws the pictures for shared links and the street under our emails                                                                                                             |
| `tsx scripts/ffcs-data.mts <course lists folder> '<semester>'`                              | Rebuilds the planner's section lists                                                                                                                                            |
| `node --conditions=react-server --import tsx scripts/papers-index.mts`                      | Asks every paper source about every course and rewrites `lib/papers/courses.json`, the list behind the sitemap and the course list. Takes several minutes                       |
| `node scripts/index-now.mjs`                                                                | Tells Bing and the other IndexNow search engines about every page in the live sitemap. Run it after a release that adds or changes public pages. Google does not take part      |
| `node scripts/check-release.mjs [site]`                                                     | Loads every new file of the live release and nine pages, for up to three minutes, and checks that each page really loads its stylesheets. The last step of `pnpm deploy:worker` |
| `node scripts/check-worker.mjs 4173`                                                        | Loads the public pages of a local preview, some of them twice                                                                                                                   |
| `node scripts/check-access-state.mjs`, `check-dream.mjs`                                    | Run the built limits store and overnight workflow in the local Workers runtime. Need `pnpm build:worker`                                                                        |
| `pnpm seed:rag --chunk 200`                                                                 | Fills an empty knowledge database. `--custom '...'` adds one text and `--pdf <path>` adds files. `--fresh` deletes the table first                                              |
| `tsx scripts/sync-rag.ts --confirm-sync <branch>`                                           | Replaces the knowledge rows made from the repository and keeps the rest                                                                                                         |
| `tsx scripts/sync-regulations.ts <file.pdf> <version> [--confirm-sync]`                     | Replaces the stored academic regulations with a newer PDF. Without the flag it only counts the chunks                                                                           |
| `tsx scripts/sync-student-notes.ts --confirm-sync`                                          | Reads new or changed forum threads into notes. Needs `REDDIT_DATABASE`, `DATABASE_URL2` and `OPENAI_API_KEY`                                                                    |
| `tsx --conditions=react-server scripts/query-knowledge.ts '...'`                            | Searches the knowledge base from the terminal                                                                                                                                   |
| `node scripts/dump-db-to-csv.js`                                                            | Writes every table to `scripts/dump`, which git ignores. Holds personal data                                                                                                    |
| `node scripts/keep-assets.mjs`                                                              | Carries last week's files into a new release. `pnpm deploy:worker` runs it between build and deploy                                                                             |
| `SESSION_COOKIE='next-auth.session-token=...' tsx scripts/test-chat-api.ts --message '...'` | Sends one message to `next dev` on port 3000. `--cookie` works too                                                                                                              |
| `tsx scripts/sanitize-existing-tool-invocations.ts [--dry-run]`                             | Removes VTOP logins from tool calls in old messages                                                                                                                             |

## Tests that need a database

Each needs its own empty database with the app's tables (`DATABASE_URL=... pnpm db:push`), at an address that starts with `postgresql://root@127.0.0.1`.

| Setting                    | Test                                               |
| -------------------------- | -------------------------------------------------- |
| `CAMPUS_TEST_DATABASE_URL` | Syncing, claims and reading files                  |
| `DREAM_TEST_DATABASE_URL`  | A whole night, stopped and resumed at every step   |
| `VTOP_TEST_DATABASE_URL`   | VTOP tasks, from the first question to the receipt |

The VTOP one also starts the proxy, so run `npm ci` in `services/proxy-service` once. Then set all three and run `pnpm test`.

## Evals

`tsx` needs `--conditions=react-server` for these. A model is written as `provider:model:effort`.

| Command                                                                      | What it does                                                                                                          |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `evals/real/answers.mts --live [model]`                                      | Asks a few fixed questions                                                                                            |
| `evals/real/run.mts <cases.json> <output.json> [model] [dollars] [how many]` | Runs real, cleaned questions with live campus lookups. Databases are read only and tools that write are faked         |
| `evals/real/judge.mts <runs.json> <output.json> [--past <cases.json>]`       | Grades answers with yes or no questions. The judge never sees which prompt wrote one. `JUDGE` picks the model         |
| `evals/real/label.mts`                                                       | Labels a random sample of past replies                                                                                |
| `evals/real/pages.mts`                                                       | Two judges pick the better study page without knowing who wrote it                                                    |
| `evals/vtop-flow.ts`                                                         | Compares the VTOP flow with an older version, on this computer only. `--real MODEL` uses a model for the wording step |
| `evals/worker-turns.mjs`                                                     | Chat turns against a throwaway local Worker with fake keys and no outside requests                                    |

## Services

- `services/proxy-service`: `npm run bench` measures the proxy with a fake cli-top. `FAKE_LOGIN_MS=0` leaves out the simulated login.
- `services/proxy-service`: `VTOP_USERNAME=... VTOP_PASSWORD=... npm run demo:mcp` walks the course page flow with `MCP_OAUTH_ENABLED=false`.
- `services/deep-search`: `npm run scrape` saves new forum threads. See its [readme](../services/deep-search/README.md).
- `tests/papers-archive.integration.ts` needs `TEST_PAPERS_DATABASE_URL`, a throwaway local PostgreSQL database.
