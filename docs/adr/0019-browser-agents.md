# 0019 Tools for the agent in someone's browser

## Why

Some browsers come with an agent that works on pages for the person using them. Without help it reads the screen and clicks around, which is slow and often wrong. WebMCP lets a page hand it functions instead. A student can then ask their own agent about their attendance, and it reads the same records our chat reads.

## Decided

**What is offered** (`lib/agent-tools.ts`)

- Only reading. Leave, night slips, notes and settings are not offered. A request to VTOP is sent from the card by the student, as in [ADR 0003](0003-actions-happen-once.md).
- The tools are the chat's own, so an answer is the same in both places and there is one version to fix. They have their own names and descriptions, because the chat's talk about cards an outside agent does not have.
- `read_my_records` gives what the chat is told about the student (`lib/campus/brief.ts`) and never opens VTOP. `check_vtop` follows the pace in [ADR 0002](0002-gentle-vtop.md), so an agent that keeps asking gets the saved copy.
- Descriptions stay under 500 characters, which is Chrome's advice. Anything with words written by other people is marked untrusted: records hold class messages, and papers and opinions come from elsewhere.

**Who can call them** (`app/api/agent-tools/route.ts`)

- The session decides whose records are read. No tool takes a student as input. Someone who still owes the second step is signed out here too.
- Only our own page can call the route. The tools are not exposed to other sites or frames, and no other site can frame ours.
- Calls have their own counter with the same limits as messages, so a busy agent cannot use up the student's chat.
- `agentTools` in the control room turns it all off.

**In the page** (`components/agent-tools.tsx`, `lib/browser-agent.ts`)

- The code loads only in a browser that has WebMCP, so nobody else pays for it. Signed-out pages offer nothing.
- The interface was renamed in December 2026. Chrome 162 has `window.toolManager`. Older versions, and ChatGPT's browser, have `document.modelContext`, which Chrome drops in 166. Both are supported and the newer one wins. After that the older branch can go.
- The older one replaces every error with "Tool execution failed", so there the reason comes back as the answer.
- No polyfill. An agent that cannot see the tools does not see a polyfill either.

## What follows

The list comes from the server, so a new tool needs no change in the browser code. Write its description for an agent that has never seen the site.
