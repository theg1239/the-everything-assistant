# Study hub

A page about one student's day, written by a model overnight. There are no fixed sections. The page can hold whatever seems worth saying, and it may say little.

## A night

Every five minutes the Worker looks for students whose morning is 75 to 105 minutes away and starts one `Overnight` workflow for each (`lib/dream/schedule.ts`, `lib/dream/night.ts`).

1. **Reserve** a place under the daily limit.
2. **Refresh** the records from VTOP, only the parts that are due.
3. **Read course pages**, two a night at most.
4. **Write.** The model gets the records, what changed, the student's notes and wishes, and yesterday's page. It can look a few things up, such as a course file, past papers, the campus knowledge base, the web for one of their subjects, and the campus forecast from [Open-Meteo](https://open-meteo.com) (`lib/dream/agent.ts`).
5. **Check.** Every number must exist in the records and every part must work (`lib/dream/check.ts`). A second pass by the model looks for wrong claims and for anything the letter left out. A page that fails goes back for another try.
6. **Publish** the page and save anything learned.
7. **Send the letter** at the chosen time, if the student wants one and the writer had something to say.

If VTOP does not answer, nothing is written and yesterday's page stays.

A student gets a page only if they turned it on, linked VTOP and opened the hub in the last two weeks.

## Numbers that stay right

A page is Markdown with working parts. The writer does not type "82%". It writes `{os_percent}`, and the page fills in the current value when it opens. The available names come from `lib/campus/facts.ts`.

## What a student can do

Ask for a change, undo it, keep a page, remove one, tick things off, and undo what the writer learned about them. These are in `app/actions/hub-pages.ts`. Ticks and settings are stored apart from the text, so a rewrite does not lose them.

## Sketches

The writer may draw a small interactive sketch. It runs in a frame with no network and no access to the page around it (`app/hub/sketch`).

## Emails

`lib/email` sends through Cloudflare. A letter is claimed before it is sent and never retried, because a repeat cannot be recognised. Rows in `dreams` that say `claimed` or `uncertain` should be left alone.

Links in a letter are signed. Opening one only asks. Pressing the button votes or unsubscribes.

## States of a run

| `dreams.status` | Meaning                                            |
| --------------- | -------------------------------------------------- |
| `running`       | Working on it                                      |
| `silent`        | Page written, no letter                            |
| `ready`         | Letter waiting for its time                        |
| `sent`          | Letter accepted by the mail service                |
| `unsent`        | Page written, the letter was never handed over     |
| `uncertain`     | The mail service gave no clear answer              |
| `failed`        | Nothing was written, usually because VTOP was down |

## Try it

```bash
ONLY=first-link NIGHTS=2 pnpm exec tsx evals/dream.ts
```

This runs made-up students through a few nights without a real model. Add `--real` to use one, which costs money. [ADR 0007](adr/0007-study-hub.md) has the reasons behind the design.
