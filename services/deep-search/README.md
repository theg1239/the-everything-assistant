# Deep search

Saves threads from student forums to a PostgreSQL database. It runs on your own computer when you start it, and nothing in the app calls it. The app reads those threads into notes with [`scripts/sync-student-notes.ts`](../../docs/campus-data.md#student-notes). [ADR 0015](../../docs/adr/0015-student-notes.md) has the reasons.

## Set up

Needs Node.js 22.12 or newer and its own PostgreSQL database with `pgvector`.

```bash
cd services/deep-search
npm ci
npm run init
```

Set `REDDIT_DATABASE` and `OPENAI_API_KEY`. A database made before the `video` column and the `BIGINT` `source_id` needs `npm run migrate` once.

## Commands

| Command                                 | What it does                                  |
| --------------------------------------- | --------------------------------------------- |
| `npm run scrape`                        | Saves new threads from every forum listed     |
| `npm run stats`                         | Counts what is saved                          |
| `node cli.js clean --days 30 --confirm` | **Deletes** threads older than that many days |

## Settings

| Variable                      | Default                  | Purpose                               |
| ----------------------------- | ------------------------ | ------------------------------------- |
| `REDDIT_DATABASE`             | required                 | Its own database                      |
| `OPENAI_API_KEY`              | required                 | Embeddings and image reading          |
| `TARGET_SUBREDDITS`           | `Vit`                    | Forums to read, separated by commas   |
| `MAX_POSTS_PER_SUBREDDIT`     | `5000`                   | Most posts for each forum             |
| `MAX_PAGES_PER_SUBREDDIT`     | `50`                     | Most pages of the list to open        |
| `MIN_UPVOTES_THRESHOLD`       | `5`                      | Posts with a lower score are left out |
| `IMAGE_ANALYSIS_ENABLED`      | `false`                  | Reads the text in pictures            |
| `VIDEO_ANALYSIS_ENABLED`      | `false`                  | Reads videos                          |
| `DEEP_SEARCH_EMBEDDING_MODEL` | `text-embedding-3-large` | Embedding model                       |
| `DEEP_SEARCH_EMBEDDING_DIM`   | `768`                    | Embedding size                        |

`npm test` checks the page reader without a database or network.
