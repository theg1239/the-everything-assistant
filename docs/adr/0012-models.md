# 0012 Which model does what

## Decided

- The chat model answers without thinking, which keeps replies fast. It calls `thinkFirst` when a problem takes several steps of working, and the rest of that reply runs at medium effort (`lib/think-first.ts`). Without it, a sign lost in the first line of a derivation went unnoticed.
- `lib/model-registry.ts` holds the defaults, and the control room can change them. Claude always thinks a little, so its lowest effort is `low`.
- Guest chat stays with OpenAI, because guests may search once with OpenAI's own web search. Decisions and embeddings exist only there too.
- A safety filter can stop a harmless question. `fallbacks: 'default'` lets another Claude answer it (`lib/ai.ts`).
- Tools and shared rules come first in the prompt and are the same for everyone, so the provider can reuse them (`lib/prompts.ts`).
- A provider may ignore a cancel, or wait for its own retries, so a tool read has its own time limit (`lib/tools.ts`).
- Course lookups without a filter visit every school. The lists load together first.
- Options are ranked without changing their VTOP ids or hiding any (`lib/vtop-resolve.ts`).
- For follow-up suggestions the small model drafts six and marks each `new` or `said`, and only the new ones show (`lib/suggestions.ts`). Asked for three good ones directly, it kept asking what the answer had just said. One that asks to find something already asked for, shown or answered is dropped in code.
- Sums go through the `calculate` tool. Without it the model wrote one figure and worked out another in the same answer.
- Forgetting is its own tool and deletes the note. With only a tool that saves, the model wrote a new note about what to forget and said it was gone.
- A table whose second line has the wrong number of cells is repaired before it is drawn (`lib/markdown-table.ts`).
- When the same tool runs again after an empty result, only the later card shows. Several web lookups become one line (`components/tool-call-display.tsx`).
- Markdown eats the backslashes in TeX before the maths plugin sees them, so `lib/markdown-math.ts` rewrites them first and keeps the indent inside numbered steps and the marks of a quote.
- Changing a line in `lib/link-preview.ts` means running `scripts/link-previews.mts` again.
