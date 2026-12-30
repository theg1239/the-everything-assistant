# 0015 Deep search

`services/deep-search` is not part of the Cloudflare release. `AGENTIC_RAG.md` there describes the flow and the numbers.

## Decided

- Every `/api` address needs the secret and the service does not start without it. Browsers are allowed only from listed origins.
- Search joins vector and full text results by rank. No code reads the words of the question. PostgreSQL splits them, and a second form joins them with OR, so partial matches still count.
- One call asks, for each result, whether it helps answer the question. The probability is the score. The question is always the student's own, so scores from different rounds compare.
- A result is kept above the threshold, which was chosen from the labelled set in `test/fixtures`. If none pass, the best few are kept. If the call fails, the search order is used, never word counting. A result the model refuses is left out and the rest are asked again once.
- One call takes at most 400 questions.
- Duplicates are removed by id, by source and by identical text.
- It has its own database and no fallback to the app's address, because it creates its tables when it starts.
- Embeddings are made in one batch before a connection is taken, so no transaction waits on the provider. If the batch fails, each text is tried alone.
- Comments are stored a few at a time.
- Instructions go in `instructions`, because the library refuses `system` messages in the list.
- Writing the search log does not delay the answer.
