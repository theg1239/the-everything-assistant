# 04 · Companion Services

Besides the main Next.js app, the repo contains standalone services and clients that provide specialized backends for the web app. This doc summarizes what each active service does, how it talks to the core app, and how to run or extend it.

---

## 1. VTOP Proxy Service (`services/proxy-service`)

### Purpose

- Bridges the assistant and [cli-top](https://cli-top.acmvit.in) v2.12.1 (Linux build committed at `services/proxy-service/binary`, override with `BINARY_PATH`). It drives cli-top only through its machine-facing `cli-top proxy <user> <password> <command> [flags]` JSON protocol: one zod-validated envelope per run, `selection_required` steps instead of prompts, no stdin/stdout scraping.
- Exposes every cli-top proxy command (profile, marks, grades, attendance, timetable, today, tomorrow, dayafter, holiday, calendar, exams, cgpa, receipts, hostel, library-dues, msg, events, leave/nightslip status **and apply**, da, facility, syllabus, course-page, course-page-archive, course-allocation, sync) plus the legacy aliases. The command list, per-command flag allow-list, multi-step steps and cache TTLs come from the shared root `hub-capabilities.json`.
- Multi-step commands use one generic model: a request either completes or returns `needs_selection` / `needs_input` / `needs_confirmation` with options and an encrypted, short-lived `continuation` token; `POST /vtop/continue` with a `choice` resumes it by re-running cli-top with the accumulated flags (stateless, survives restarts). Steps list every option cli-top offered (`step.options[].id`); the proxy only auto-advances when there is exactly one option (`progress[].auto`). `choice` must be an offered id (or ids / `"1,3-5"` / `"all"` for multi-select), a raw value for input steps, or a boolean for confirmations; anything else is a `400 invalid_input` listing `validIds`. There is no natural-language `select` matching (a `select` field is rejected).
- Downloads (course materials, syllabus, DA papers, exam `.ics`) are collected from a private per-run `HOME`, served through HMAC-signed expiring `/files/...` links (plus a `.zip` bundle) and deleted after `FILE_TTL_SECONDS`.
- Performance: per-user TTL cache for reads, single-flight de-duplication, a queue with global + per-user concurrency caps (1 VTOP session per student at a time), one-login `sync` batches (NDJSON streaming), and a cached cli-top kill-switch document so children skip a blocking HTTPS fetch per spawn.
- Security: every VTOP endpoint requires the shared secret `PROXY_API_KEY` (`Authorization: Bearer`, fail-closed); MCP transports use OAuth 2.0 + PKCE (consent secret required, no auto-registration by default, refresh-token rotation). cli-top children get an allow-listed environment and an isolated working directory. See the service README for details and known limits (cli-top only accepts the password as an argument).

### Endpoints

| Route                                     | Description                                                                                 |
| ----------------------------------------- | ------------------------------------------------------------------------------------------- |
| `POST /vtop`                              | Run a command: `{ command, username, password, flags?, confirm?, fresh? }`.               |
| `POST /vtop/continue`                     | Continue a multi-step command: `{ continuation, choice, password }`.                      |
| `POST /sync` (alias `/vtop-sync`)         | Batch refresh with one login; `?stream=1` streams NDJSON (cached entries first).          |
| `POST /vtop-interactive`, `…-continue`    | Legacy course-page workflow API (adapter over the generic workflow).                      |
| `GET /files/:id/:name`, `/files/bundle/…` | Signed, expiring download links.                                                            |
| `POST /mcp`                               | MCP JSON-RPC (streamable HTTP or SSE): one tool per command + `vtop-continue` + `sync`.   |
| `GET /commands`                           | Catalog: commands, params, steps, kinds, cache TTLs.                                       |
| `/oauth/*`, `/register`                   | OAuth 2.0 authorization server for MCP clients.                                            |
| `GET /health` (public), `GET /stats`      | Health (binary, kill switch, auth configured) / cache, queue and file-store counters.      |

### App integration

- `lib/vtop-proxy.ts` holds the zod schemas and the HTTP client (sends `VTOP_PROXY_API_KEY`); `lib/vtop-tool.ts` holds the `queryVTOP` input schema, the exact flag mapping (`buildVtopFlags`, params filtered by the manifest's per-command allow-list) and the result shaping; `lib/tools.ts` (`queryVTOP`) uses the user's server-side stored credentials and continues workflows with `continuation` + `choice`. Pending steps (options + continuation) are included in the model's history context so a later turn can continue them.
- `components/vtop-workflow-card.tsx` renders pending steps (options, a display-only list filter, multi-select, confirmations) and downloaded files. Picking an option sends a structured choice: the chat records the option label + id as the user's message and runs `queryVTOP { command, continuation, choice }` as a direct tool call, so the next step or result appears in the same chat without the model re-reading the choice from text.
- Tests: `cd services/proxy-service && npm test` (node:test against a protocol-faithful fake cli-top in `test/fixtures/`); `npm run bench` for latency numbers.

---

## 2. Papers Portal (`services/papers`)

### What It Is

- A standalone Next.js app allowing admins to upload exam papers (PDFs or pasted images), run OCR, and review stored papers.
- Components:
  - `components/upload-form.tsx` (drag/drop, paste, multiple file support, upload progress).
  - `components/papers-list.tsx` (paginated gallery).
  - `actions/uploadPaper.ts` (Server Action hooking to Cloudinary, `pdf-lib`, sharp, and OpenAI structured vision output).
- Tailwind UI with glassmorphism, fancy backgrounds, and card-based layout (`src/app/page.tsx`).

### Storage

- Uses Drizzle ORM with `drizzle.config.ts` (SQLite or Postgres, depending on env).
- Upload pipeline:
  1. Validate file types/size and merge if multiple images are pasted.
  2. Upload to Cloudinary (envs: `CLOUDINARY_*`).
  3. Feed the PDF into `generateObject` (GPT-5.6 Luna) with `PaperMetadataSchema`.
  4. Save metadata + OCR text in the DB (`db/schema.ts`).
  5. Emit toast notifications + refresh list via ref callbacks.

---

## 3. FFCS Chrome Extension (`services/ffcs-extension`)

- Minimal MV3 extension that injects `content.js` into `vtop.vit.ac.in` pages.
- Popup (`popup.html` + `popup.js`) offers a “Scrape” button. On click:
  - Checks if the active tab is VTOP.
  - Injects `content.js`, which scrapes course allocation tables and triggers a download (CSV).
  - Popup receives status updates via `chrome.runtime.onMessage`.
- Manifest permissions: `activeTab`, `scripting`, `downloads`, host permissions for VTOP.

---

## 4. Running Everything Together

| Service            | Default Port         | Start Command                                   | Depends On                                                                                  |
| ------------------ | -------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Main Next.js app   | 3000                 | `npm run dev`                                   | CockroachDB (`DATABASE_URL`), Redis, Google OAuth, VTOP proxy (optional), Resend (optional) |
| VTOP proxy         | 3001 (if standalone) | `cd services/proxy-service && npm run dev`      | VTOP CLI binary, `hub-capabilities.json`, OAuth envs                                        |
| Papers portal      | 4000 (configurable)  | `cd services/papers && npm run dev`             | Cloudinary, Drizzle DB                                                                      |

---

## 5. Operational Tips

- **Secrets**: each service ships with an `.env.example`; copy it before running anything.
- **Logging**: the VTOP proxy logs only method/path/status/duration and masked usernames (never credentials, argv or VTOP output); `PROXY_VERBOSE_LOGS=1` adds debug logs outside production.
- **Health Checks**: expose `/health` endpoints to uptime monitors.

Use this doc whenever you need to extend a companion service, debug cross-channel messaging, or understand how the assistant stretches beyond the browser UI.
