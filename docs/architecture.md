# Architecture

## The pieces

```
browser
  │
  ▼
Worker (worker/index.ts)
  ├─ pages, routes, server actions      app/
  ├─ AccessState, a Durable Object      limits, codes, second step
  ├─ ListeningRoom, a Durable Object    one per music room
  ├─ Overnight, a Workflow              one per student and night
  ├─ R2                                 private uploads
  ├─ Hyperdrive ──────────────────────► app, knowledge and papers databases
  ├─ OpenAI, Anthropic, Parallel
  └─ vtop-proxy (Worker + container) ─► VTOP
```

The same code runs on Node with `pnpm dev`. The Worker build swaps five imports for Cloudflare versions. The list is in `vite.config.mts`, and it matches the exact import path:

| Import                      | On Cloudflare              |
| --------------------------- | -------------------------- |
| `@/lib/runtime`             | `worker/runtime.ts`        |
| `@/lib/access-store`        | `worker/access-store.ts`   |
| `@/lib/upload-storage`      | `worker/upload-storage.ts` |
| `@/lib/listen/rooms`        | `worker/rooms.ts`          |
| `@/prisma/generated/client` | the Worker's Prisma client |

## A request

1. `worker/index.ts` sends plain `http` and the bare domain to `https://www`, and passes live connections to their room.
2. It opens a scope for the request. Database clients belong to that scope and close after the last byte (`lib/request-resource.ts`). Never keep a client in a module variable. [ADR 0001](adr/0001-worker-runtime.md) explains what happens if you do.
3. The page or route runs. `auth()` treats a session that still owes its second step as signed out.
4. The Worker adds the security headers, a fresh script nonce and `private, no-store`.

## Reading and changing data

- **Pages** load their first data on the server, so the document arrives full.
- **Server actions** in `app/actions` make every change. Each checks the session, the input and the limit, in that order.
- **Routes** in `app/api` exist for what an action cannot do: streams, uploads, reads the browser repeats, sign in callbacks and links in emails.
- In the browser, server data lives in TanStack Query, and typed text and the player live in small stores outside React.

## Databases

There are three, each with its own Hyperdrive.

| Database  | On Node               | Holds                                                |
| --------- | --------------------- | ---------------------------------------------------- |
| App       | `DATABASE_URL`        | Everything in `prisma/schema.prisma`                 |
| Knowledge | `DATABASE_URL2`       | `vit_rag_chunks`: text, embedding and a vector index |
| Papers    | `PAPERS_DATABASE_URL` | The papers portal's archive. The app only reads it   |

The main tables in the app database:

| Table                                                        | Holds                                              |
| ------------------------------------------------------------ | -------------------------------------------------- |
| `users`, `accounts`, `sessions`, `webauthn_credentials`      | People and how they sign in                        |
| `chats`, `messages`, `votes`, `chat_shares`                  | Conversations                                      |
| `memories`, `memory_settings`                                | What a student asked it to remember, or it learned |
| `vtop_credentials`                                           | Encrypted VTOP logins                              |
| `vtop_snapshots`, `campus_syncs`, `campus_changes`           | Saved records, the last visit, what changed        |
| `vtop_tasks`                                                 | Open requests and file lookups                     |
| `dreams`, `hub_pages`                                        | Overnight runs and the pages they wrote            |
| `app_settings`, `broadcasts`, `token_usage`, `security_logs` | Control room, announcements, usage, sign in events |

`whatsapp_*` belongs to the WhatsApp bot, which is not running. `canvas_documents` is from an older version and nothing reads it.

## Limits

`AccessState` keeps one small record per subject: a person, a guest, a network. It counts messages, guards against repeated codes and remembers which sessions passed the second step. A record deletes itself when it is no longer needed. If the store cannot be reached, protected actions stop. The numbers come from the control room.

## Settings

`lib/settings` holds switches, limits, models, planner dates and the notice line. Defaults come from the environment, saved values from `app_settings`. A Worker keeps them for 15 seconds, so a changed limit or switch applies within that time. Pages are drawn from the last copy seen nearby (`shownSettings`) and check for a newer one behind the answer, so the first page after a change can still show the old state.

## Security

- Records and files are always looked up by their owner.
- VTOP passwords are encrypted with a key that is not in the database ([ADR 0004](adr/0004-vtop-passwords.md)). The browser never gets them back.
- Text from models, web pages, files and other people is never trusted ([ADR 0006](adr/0006-untrusted-input.md)).
- Sign in and the second step are in [ADR 0005](adr/0005-sign-in-and-second-step.md).
