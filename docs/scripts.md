# Scripts and evals

Run from the repository root. `tsx` means `node_modules/.bin/tsx`.

| Command                                                                                     | What it does                                                                                        |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `node scripts/comments.mjs`                                                                 | Fails when a file has more comments than `scripts/comments.json` allows. Part of `pnpm lint`        |
| `node scripts/comments.mjs list [paths]`                                                    | Lists comments as `file:line text`                                                                  |
| `node scripts/comments.mjs delete <paths or file:line>`                                     | Deletes comments and leaves the code as it was                                                      |
| `node scripts/comments.mjs lower`                                                           | Lowers the allowed counts to what is left. It never raises one                                      |
| `CHROME=/path/to/playwright-core tsx scripts/link-previews.mts`                             | Draws the pictures for shared links and the street under our emails                                 |
| `tsx scripts/ffcs-data.mts <course lists folder> '<semester>'`                              | Rebuilds the planner's section lists                                                                |
| `node scripts/keep-assets.mjs`                                                              | Carries last week's files into a new release. `pnpm deploy:worker` runs it between build and deploy |
| `SESSION_COOKIE='next-auth.session-token=...' tsx scripts/test-chat-api.ts --message '...'` | Sends one message to `next dev` on port 3000. `--cookie` works too                                  |
| `tsx scripts/sanitize-existing-tool-invocations.ts [--dry-run]`                             | Removes VTOP logins from tool calls in old messages                                                 |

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
- `services/deep-search`: `OPENAI_API_KEY=... node scripts/benchmark-relevance.js` grades the relevance judge. `BENCH_RUNS` defaults to 3.
- `tests/papers-archive.integration.ts` needs `TEST_PAPERS_DATABASE_URL`, a throwaway local PostgreSQL database.
