# Deep search

Express API and Reddit scraper backed by PostgreSQL with `pgvector` and an agentic retrieval service. It is not part of the current Cloudflare release.

See [docs/adr/0015-deep-search.md](../../docs/adr/0015-deep-search.md) for architecture decisions and [AGENTIC_RAG.md](./AGENTIC_RAG.md) for the retrieval and relevance pipeline.

## Set up

Requires Node.js 22.12 or newer and a dedicated PostgreSQL database with `pgvector`.

```bash
cd services/deep-search
npm ci
```

Set `REDDIT_DATABASE`, `OPENAI_API_KEY`, and `DEEP_SEARCH_API_SECRET`.

Initialize tables on a new database:

```bash
npm run init
```

If you are upgrading an older database created before the `video` column and `BIGINT` `source_id` changes, run the one-time migration once:

```bash
npm run migrate
```

## Run

```bash
npm run dev
# or
npm start
```

Other CLI commands: `npm run scrape`, `npm run stats`, `npm run status`, and `node cli.js clean --days 30 --confirm`.

## API

Every `/api/*` route requires `Authorization: Bearer <DEEP_SEARCH_API_SECRET>`. `GET /health` is public.

- `GET /health`
- `POST /api/ask` (`{ query, conversationHistory? }`)
- `POST /api/search` (`{ query, limit? }`)
- `POST /api/search/videos` (`{ query, limit? }`)
- `GET /api/stats`
- `GET /api/trending`

Example:

```bash
curl -X POST http://127.0.0.1:3002/api/ask \
  -H "Authorization: Bearer $DEEP_SEARCH_API_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"query":"how is hostel allotment handled?"}'
```

## Settings

| Variable | Default | Purpose |
| --- | --- | --- |
| `REDDIT_DATABASE` | required | Dedicated PostgreSQL connection string |
| `OPENAI_API_KEY` | required | API key for embeddings, Decisions, and answers |
| `DEEP_SEARCH_API_SECRET` | required | Shared bearer secret for `/api/*` |
| `DEEP_SEARCH_INSECURE_DEV` | unset | Set to `1` for unauthenticated local dev outside production |
| `DEEP_SEARCH_ALLOWED_ORIGINS` | empty | Comma-separated CORS origins for browser callers |
| `PORT` | `3002` | Listen port |
| `TARGET_SUBREDDITS` | configured default | Comma-separated subreddit names to scrape |
| `SCRAPE_INTERVAL_HOURS` | `6` | Scheduled scrape interval in hours |
| `ENABLE_INITIAL_SCRAPE` | `false` | Set to `true` to scrape on startup |
| `MAX_POSTS_PER_SUBREDDIT` | `5000` | Max posts fetched per subreddit |
| `MAX_PAGES_PER_SUBREDDIT` | `50` | Max pagination pages fetched per subreddit |
| `MIN_UPVOTES_THRESHOLD` | `5` | Minimum score required to store a post |
| `IMAGE_ANALYSIS_ENABLED` | `false` | Set to `true` to analyze image posts |
| `VIDEO_ANALYSIS_ENABLED` | `false` | Set to `true` to analyze video posts |
| `DEEP_SEARCH_EMBEDDING_MODEL` | `text-embedding-3-large` | Embedding model id |
| `DEEP_SEARCH_EMBEDDING_DIM` | `768` | Embedding vector size |
| `DEEP_SEARCH_OPENAI_BASE_URL` | `https://api.openai.com/v1` | OpenAI API base URL |
| `SIMILARITY_THRESHOLD` | `0.5` | Similarity threshold for video search |
| `MAX_CONTEXT_LENGTH` | `4000` (`3200` in RAG) | Max characters passed to embedding or RAG context |
| `DEEP_SEARCH_DECISION_MODEL` | `gpt-6-luna` | Decisions model id for relevance scoring |
| `DEEP_SEARCH_RELEVANCE_THRESHOLD` | `0.5` | Minimum `P(relevant)` to keep a result |
| `AGENTIC_SEARCH_LIMIT` | `20` | Retrieval results per pass |
| `AGENTIC_RELEVANCE_CANDIDATES` | `15` | Candidates judged per pass (capped at 400) |
| `AGENTIC_FIRST_PASS_MIN_RESULTS` | `4` | Confident results needed to stop after pass one |
| `AGENTIC_RELEVANCE_TIMEOUT_MS` | `3000` | Timeout for the Decisions call |
| `AGENTIC_REFINEMENT_TIMEOUT_MS` | `3000` | Timeout for query refinement |
| `AGENTIC_RESPONSE_TIMEOUT_MS` | `12000` | Timeout for primary answer generation |
| `AGENTIC_RESPONSE_MAX_OUTPUT_TOKENS` | `1200` | Max output tokens for primary answer |
| `AGENTIC_RESPONSE_RETRY_TIMEOUT_MS` | `5000` | Timeout for compact answer retry |
| `AGENTIC_RESPONSE_RETRY_MAX_OUTPUT_TOKENS` | `550` | Max output tokens for compact retry |
| `LOG_LEVEL` | `info` | Winston log level |

After changing the embedding model, re-embed stored rows before relying on vector search.

## Tests

```bash
npm test
```

Runs the relevance and Reddit HTML parser unit tests offline without a database or network.
