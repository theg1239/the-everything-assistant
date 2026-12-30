# Product

What a person can do, and where to find it in the code. [DESIGN.md](../DESIGN.md) describes how it should look.

## Chat

`/` for a new chat, `/chat/[id]` for a saved one. The main file is `components/chat-interface.tsx`.

- Answers stream in. They can be stopped, asked for again, copied and voted on. Editing a question replaces everything after it.
- An answer can hold working parts: sliders, charts, checklists, quizzes, schedules (`lib/answers`, `components/answer-parts.tsx`). Results from VTOP, papers and menus show as cards (`components/artifacts`).
- "Think harder" uses a stronger model for one question. It is the only switch. The model picks its own tools.
- Pictures, PDFs and Word files up to 25 MB can be attached, dropped or pasted. PDFs open beside the chat (`components/pdf-dock.tsx`).
- Suggestions on the home screen come from the student's own records (`lib/campus/questions.ts`). After an answer there are a few follow-up questions, which can be turned off.
- A chat can be shared as a link. The link shows the chat as it was at that moment and can be withdrawn.

**Without an account** a visitor gets 10 messages a day and the public tools. Signing in brings that chat along (`lib/guest-import.ts`).

## Study hub

`/hub`. A page written for one student each night, with live numbers from their records. They can ask for changes, keep pages, undo and get it by email. See [Study hub](study-hub.md).

## Course planner

`/planner`. Choose courses, teachers and free hours, and it finds weeks without clashes. The chat uses the same planner (`lib/planner`). The sidebar shows it only during registration, on dates set in the control room.

## Music

A player in the sidebar takes YouTube links and searches. A room at `/listen/[code]` keeps up to 30 people on the same second of the same song (`lib/listen`, `worker/listening-room.ts`).

## Account

- Sign in with Google or with a code sent by email. There are no passwords.
- An optional second step: authenticator app, passkey or email code, with backup codes.
- Settings: appearance, morning page and email, memory, VTOP, custom MCP servers, data. Deleting the account removes its files and rows.

## Pages anyone can open

`/features` and the pages under it, `/updates`, `/guidelines/terms` and `/guidelines/privacy`. Change the privacy page when you change what is stored or who receives it.

## Control room

`/mgmt`, for the account in `RATE_LIMIT_ADMIN_EMAIL`. Everyone else sees the normal "not found" page. See [Operations](operations.md#control-room).
