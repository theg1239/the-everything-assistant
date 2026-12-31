# Operations

## Control room

`/mgmt`, for the one account in `RATE_LIMIT_ADMIN_EMAIL`. Every page and action checks that again.

| Page          | For                                                                                     |
| ------------- | --------------------------------------------------------------------------------------- |
| Overview      | People, answers and tokens over 30 days, the health of each service, last night's pages |
| Switches      | Turn a feature off, choose when the planner shows, put one line above every chat        |
| Limits        | Messages, guests, web searches, study pages, emails                                     |
| Models        | Which model does which job. A choice is saved only after it answers a test              |
| People        | Find someone, see their use, reset limits, pause, sign out everywhere, read their chats |
| Tips          | Answers to "is this still true?", to pass on to other students or drop                  |
| Announcements | A note that opens once for each person, for two weeks                                   |

A change applies within 15 seconds. The first page someone opens after it may still show a button that no longer works, and the next one is right. Reading somebody's chats is for solving their problem, nothing else.

## Now and then

- **Daily.** Look at the overview: failed pages, health, an unusual jump in tokens.
- **Monthly.** Check spending at Cloudflare, OpenAI, Anthropic and Parallel. Update packages.
- **Each semester.** Work through [Campus data](campus-data.md#what-to-update-and-when).

## When something is wrong

| You see                                     | Look at                                                                                                        |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Every answer fails                          | Health in the overview, then the model provider's status. Pick another model under Models                      |
| VTOP does not answer for anyone             | Is the portal itself up? Then the proxy's `/health`. Switch VTOP off meanwhile, and saved records keep working |
| One student's VTOP stopped                  | VTOP refused their login, so they have to link again. The app does not try by itself                           |
| No study pages this morning                 | `dreams` for that day. `failed` usually means the refresh did not finish. Then check the daily limit           |
| No emails                                   | The email limit, the letters switch and Cloudflare Email Sending                                               |
| Guests are refused                          | The limit per network. A whole campus can share one address                                                    |
| A page looks unstyled right after a release | `node scripts/check-release.mjs`. It should fix itself in a minute or two                                      |
| An answer about dates or rules is wrong     | Fix the source in [Campus data](campus-data.md) and sync. Do not patch the prompt                              |

`cf tail` shows the Worker's log. Logs carry short reasons, not messages, addresses or passwords. Keep it that way.

## Data

- **Back up** before changing tables or rows by hand. `node scripts/dump-db-to-csv.js` writes every table to `scripts/dump`, which git ignores. Those files hold personal data, so delete them when you are done.
- **Change tables** in `prisma/schema.prisma`, try `pnpm db:push` on a copy, then apply the same change to production. Never accept a warning about losing data without reading it.
- **Deleting an account** removes its files first, then its rows.
- Leave `claimed` and `uncertain` rows in `dreams` alone. Sending those again could write to someone twice.

## If a secret leaks

1. Make a new one where it came from and set it on the Worker.
2. For `VTOP_CREDENTIALS_KEY` or `MFA_SECRETS_KEY`, keep the old value under `_PREVIOUS` so saved data still opens.
3. Changing `NEXTAUTH_SECRET` signs everyone out and breaks links in sent emails. It also breaks backup codes unless `MFA_BACKUP_CODE_PEPPER` is set.
4. The proxy's key exists twice. Change `PROXY_API_KEY` on the proxy and `VTOP_PROXY_API_KEY` on the app together.
