# Agentic RAG

`POST /api/ask` answers a student's question from the Reddit knowledge base. Relevance and refinement are handled by models rather than keyword rules.

See [docs/adr/0015-deep-search.md](../../docs/adr/0015-deep-search.md) for the design decisions and [README.md](./README.md) for setup and settings.

## Flow

1. Retrieve candidates from PostgreSQL using pgvector cosine similarity and full-text search in parallel, fused with reciprocal rank fusion (`k = 60`), deduplicated, and balanced across posts, comments, and chunks.
2. Judge up to `AGENTIC_RELEVANCE_CANDIDATES` unseen candidates in one OpenAI Decisions call (`experimental_decide`, default `gpt-6-luna`). Each candidate is a boolean question against the original user question. Its `relevanceScore` is `P(true)`.
3. Stop if at least `AGENTIC_FIRST_PASS_MIN_RESULTS` candidates meet `DEEP_SEARCH_RELEVANCE_THRESHOLD`. Otherwise ask the chat model (`gpt-6.1-terra`) for one refined query and repeat steps 1 and 2 once on unseen candidates.
4. Keep up to 12 judged candidates with `P >= threshold`, sorted by probability. If none clear the threshold, keep the top 3 and tell the answer prompt that evidence is weak.
5. Generate an HTML answer with `gpt-6.1-terra` citing real authors and upvotes.

## Failure handling

- Refusal (`Experimental_DecisionRefusalError`): refused candidates are excluded and the remaining questions are retried once.
- Decisions error or timeout: if an earlier pass succeeded, keep its judgements. Otherwise use the top 8 candidates in retrieval order with `relevanceScore: null` and skip refinement.
- Refinement failure or intent drift: stop searching and answer with results already collected.

## Threshold benchmark

The default threshold `0.5` was measured against `test/fixtures/relevance-labeled.json` (8 student queries, 6 candidates each, 24 relevant, 24 not relevant):

```bash
OPENAI_API_KEY=... npm run benchmark:relevance
```

Across 3 runs with `gpt-6-luna` (144 judgements, 24 calls):

- Negatives scored at or below `0.20`; 22 of 24 positives scored at or above `0.90`.
- Every threshold from `0.3` to `0.9` gave accuracy `0.958`, precision `1.000`, and recall `0.917`. `0.5` sits in the middle of the gap.
- Pooled AUC was `0.974` (`0.972` mean per query). Call latency was p50 `503` to `545` ms and p90 `720` to `783` ms.

Re-run the benchmark if the question wording, candidate format, or decision model changes.

## API

`POST /api/ask` accepts `{ "query": "...", "conversationHistory": [] }` and returns `response`, `sources`, `confidence`, `searchResults`, `searchAttempts`, `refinedQueries`, and `serviceUsed: "agentic"`. `sources[].relevanceScore` is `P(relevant)` or `null` on retrieval-order fallback.

## Tests

```bash
npm test
```

Runs `test/relevance.test.js` with a stub decision model and no network or database.
