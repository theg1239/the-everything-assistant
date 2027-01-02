# 0009 Chats, sharing and old messages

## Decided

**Reading** (`lib/db.ts`, `lib/chat-history.ts`)

- The chat page and the model both use the latest 100 messages. Older pages are for reading and never reach the model.
- Pages are ordered by time and id, so messages from the same moment are neither skipped nor repeated. One extra row says whether more exist.
- The model gets its own earlier lookups back as real tool calls with their results, worded the same way as when they ran (`app/api/chat/lib/message-prep.ts`). A summary in words used to say that papers had not been read, and the assistant then took back right answers. The results share 60,000 characters. The newest are kept whole and the oldest are cut first, with a note that they were cut. Guests get the same with 12,000, so a question about a card does not look it up again.
- An answer the student stopped stays in what the model reads, so “continue” works. Answers that failed do not.
- A model that is too busy is one line with “retry” above the composer, and the question goes back into the composer. It leaves the conversation until it is sent again, so it is never in two places. “retry” sends what the composer holds, or the same question if it is empty. Only a limit with a time, or a paused account, opens a sheet.
- Saved notes and records come before the first message and say the app added them. Placed next to the latest question, they read as something the student had just sent.
- Ownership and messages are read together, and nothing is shown until ownership is confirmed.
- A shared chat comes with its messages in one query.
- Writes that nobody reads back do not ask for the row.
- A saved row becomes a chat message in one place (`lib/chat-message.ts`), before it reaches a component. Older rows hold tool calls without a state, so that file is the only one that knows about them. Lookups go before the text, as they do while a reply is being written, so nothing moves after a reload.
- A lookup that worked but matched nothing says `found: false`. It becomes one quiet line, and an error card means something broke. Files for a course the student does not take show nothing, because the reply says so.

- Going back to a chat returns to where the reader left it. A shared chat opens at the top.
- One part that cannot be drawn leaves the rest of the answer readable (`components/part-boundary.tsx`).

**Search**

- Searching chats looks in titles at once and in every message on the server (`hooks/use-chat-search.ts`), archived chats left out. Titles alone missed most of what people remember.

**Quizzes**

- One question that breaks the rules is left out and the others stay. A part that cannot be drawn at all is shown as plain text.
- Answers to a quiz in a chat stay in the browser, like ticks in a checklist (`lib/quiz-picks.ts`). The latest ones go along with the next message as data, so the assistant can explain a wrong one.

**Sharing**

- A link shows the chat as it was when shared. New messages need a new link.
- Anyone with the link can read it. It stays out of search, and the page does not contain the original chat's id.

**Removing**

- An archived chat keeps its address. A deleted one has none while undo holds it. If the tab closes during undo, the row goes an hour later.

**Voting**

- A vote changes only an existing message in the person's own chat.

**Guests**

- Older versions saved public chats into the guest's own. Those are recognised and left out.
- Only the latest 12 messages go to the model. The remaining count comes from the server, because a place is used even when the reply then fails.
- Two tabs may import the same chat while signing in. The second finds it already there.
- Signing in from a question that needed an account brings the chat along with its cards, and asks that question again by itself. The refusal is left out.

**Titles**

- A first message under ten characters is the title. No model is asked.
