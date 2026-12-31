# 0003 Actions that must not happen twice

## Why

A leave request, a course registration and an email all reach real people. A dropped connection does not say whether the action happened.

## Decided

**VTOP requests**

- `services/proxy-service/cloudflare/worker.js` repeats only its own readiness check. A VTOP request may submit a form, so it is sent once.
- The proxy checks the interactive protocol before it sends anything speculative. A stock program must never receive a command that could write (`src/cli/session.js`).
- Changing a choice removes an earlier approval (`src/service.js`).
- A change asked for in chat edits the draft that is open instead of starting a second one. It names only the fields to change, and a choice VTOP does not offer is left empty for the student. Only the student sends it, from the card.
- One request can appear under several replies. Only the latest card can be used, the earlier ones say it continues below (`contexts/vtop-context.tsx`).
- Before sending, `lib/vtop-task.ts` compares the options with what VTOP offers now, in case the session was replaced during review. If the connection drops, it reads the status instead of sending again.

**Chat replies**

- A reply is tried again only while nothing has been shown and no action has run (`app/api/chat/lib/stream-reply.ts`).
- The turn is saved before the first word, so a reply that was cut off can be asked for again (`turn.ts`).
- Something an answer does to the music player runs once per tab, and only while the answer is being written. Opening an old chat must not start music (`components/music/answer-music.tsx`).

**Email**

- The email service has no key to recognise a repeat. The letter is claimed before it is sent, and an unclear answer is never retried (`lib/dream/night.ts`).

**Data**

- Imported guest messages have fixed positions, so two imports at once do not double them, and explicit times keep their order (`lib/db.ts`).
- If another tab saved a hub page first, only this tab's edit is applied to the newer marks (`app/actions/hub-pages.ts`). A new draft replaces the last one. Removing a page retires all its versions together, and undo brings back only those.
- `scripts/rag-sync-transaction.ts` prepares embeddings before the write and retries only a clear serialization abort.

**Picking one of several options** (`lib/decisions.ts`)

- When code needs one option out of a list, it asks for a probability and takes the answer only at 0.8 or more. In a labelled set of VTOP choices every wrong answer scored 0.67 or less. Below the line the options go back to the chat model, which may ask the student. A failed call does the same. It never guesses.
