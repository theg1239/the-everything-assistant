# 0012 Which model does what

## Decided

- The chat model answers without thinking, which keeps replies fast. It calls `thinkFirst` when a problem takes several steps of working, and the rest of that reply runs at medium effort (`lib/think-first.ts`). Without it, a sign lost in the first line of a derivation went unnoticed.
- `lib/model-registry.ts` holds the defaults, and the control room can change them. Claude always thinks a little, so its lowest effort is `low`.
- Guest chat stays with OpenAI, because guests may search once with OpenAI's own web search. Embeddings exist only there too.
- A safety filter can stop a harmless question. `fallbacks: 'default'` lets another Claude answer it (`lib/ai.ts`).
- The chat prompt states goals and facts, not a rule for each past mistake. Cut to half its length, it answered the same questions as well or better, and looked inside papers without being told to.
- Tools and shared rules come first in the prompt and are the same for everyone, so the provider can reuse them (`lib/prompts.ts`). OpenAI only reuses a prompt up to a marked point, so the shared part ends with one that lasts 12 hours. Without it every new chat read about 7,000 tokens again, and the first word took half as long again.
- A provider may ignore a cancel, or wait for its own retries, so a tool read has its own time limit (`lib/tools.ts`).
- Course lookups without a filter visit every school. The lists load together first.
- What text means is the model's decision, never a word list, a pattern or a score. Code keeps to exact facts: permissions, limits, dates, sums, and confirming before anything is sent. Every list of words we tried let the next wording through.
- When VTOP shows a list, the model gets the student's message, their courses and every row, and says which rows it could be and whether it is sure (`lib/vtop-resolve.ts`). Unsure, or a failed call, means the student chooses, with the likely rows first. The same question, asked of their saved courses, stops a visit for a course they do not take.
- For follow-up suggestions the model writes six, each with the reply it would get, and marks the ones whose reply holds nothing new (`lib/follow-up-generator.ts`). Only the rest show. Writing the reply first is what makes the mark right. The smallest model marked too many wrongly. It sees which cards came earlier in the chat, and a quiz without its answers, since a suggestion once gave one away.
- The grey suggestion in the composer repeats the last typed word before going on, and code removes that word. Asked for the tail alone, the small model often forgot the space.
- Think harder lasts for one answer and never carries into a new chat, because it is slower and people forgot it was on.
- Suggestions, both grey and below a reply, have their own limit of six for each message a student may send (`lib/user-rate-limiter.ts`). They used to count as messages, so someone who paused while typing was stopped after three.
- Sums go through the `calculate` tool. Without it the model wrote one figure and worked out another in the same answer.
- Forgetting is its own tool and deletes the note. With only a tool that saves, the model wrote a new note about what to forget and said it was gone.
- A table whose second line has the wrong number of cells is repaired before it is drawn (`lib/markdown-table.ts`).
- Files go to the chat model as they are. Another model used to type each one out first, which took 7 to 37 seconds before the answer began.
- OpenAI needs about three seconds to turn a PDF into pictures, and less than one to look at a picture. Most past papers are one photo a page, so those photos are taken out of the PDF and sent instead (`lib/papers/scan.ts`). This is done only when a photo fills the page or is the only thing on it, and for up to 20 pages. Anything else goes as a PDF.
- PDFs a lookup opened are sent at low detail (`lib/smaller-files.ts`). A dense scanned paper came back word for word the same, for a tenth of the tokens. The AI SDK has no setting for this yet, so the request is changed on its way out. A photo at low detail did lose a line, so photos keep high detail.
- A reply has one order: a single live line while it works, then the words, then the cards, then the sources (`components/message-bubble.tsx`). Cards used to appear as each tool finished, with a “checked” line over each and “thinking” below, so the answer came last and everything moved. The words of the live line change in place (`lib/activity.ts`), and the answer starts where it was.
- Results of the same kind share one card. An empty result, or a failed one the reply explains, has none (`components/artifacts/cards.ts`).
- Markdown eats the backslashes in TeX before the maths plugin sees them, so `lib/markdown-math.ts` rewrites them first and keeps the indent inside numbered steps and the marks of a quote.
- Changing a line in `lib/link-preview.ts` means running `scripts/link-previews.mts` again.
