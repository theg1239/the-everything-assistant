# Deep search

Saves threads from student forums to a PostgreSQL database. It runs on your own computer when you start it, and nothing in the app calls it. The app reads those threads into notes with [`scripts/sync-student-notes.ts`](../../docs/campus-data.md#student-notes). [ADR 0015](../../docs/adr/0015-student-notes.md) has the reasons.

## Set up

Needs Node.js 22.12 or newer and its own PostgreSQL database.

```bash
cd services/deep-search
npm ci
npm run init
```

Set `REDDIT_DATABASE`. A database made before the `video` column needs `npm run migrate` once.

## Commands

| Command                                 | What it does                                  |
| --------------------------------------- | --------------------------------------------- |
| `npm run scrape`                        | Saves new threads from every forum listed     |
| `npm run stats`                         | Counts what is saved                          |
| `node cli.js clean --days 30 --confirm` | **Deletes** threads older than that many days |

Afterwards, from the root of the repository, read the new threads into notes:

```bash
node --env-file=services/deep-search/.env --import tsx scripts/sync-student-notes.ts --confirm-sync
```

This also needs `DATABASE_URL2` in the same file.

## Settings

| Variable                  | Default                      | Purpose                             |
| ------------------------- | ---------------------------- | ----------------------------------- |
| `REDDIT_DATABASE`         | required                     | Its own database                    |
| `OPENAI_API_KEY`          | only for pictures and videos | Reads what is in them               |
| `TARGET_SUBREDDITS`       | `Vit`                        | Forums to read, separated by commas |
| `MAX_POSTS_PER_SUBREDDIT` | `5000`                       | Most posts for each forum           |
| `MAX_PAGES_PER_SUBREDDIT` | `50`                         | Most pages of the list to open      |
| `IMAGE_ANALYSIS_ENABLED`  | `false`                      | Reads the text in pictures          |
| `VIDEO_ANALYSIS_ENABLED`  | `false`                      | Reads videos                        |

`npm test` checks the page reader without a database or network.
