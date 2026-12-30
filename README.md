<p align="center">
  <img src="public/assets/teaaa.png" alt="The Everything Assistant" width="640">
</p>

<p align="center">
  A campus companion that knows your timetable, your attendance and what's for lunch.<br>
  <a href="https://www.everything-assistant.com">everything-assistant.com</a>
</p>

## What it does

- **Answers questions** about courses, exams, rules, faculty, mess menus and placements, from a knowledge base kept by hand and checked against official notices.
- **Reads VTOP for you.** Attendance, marks, timetable, assignments and course files. It can also fill in a leave or night slip, and sends it only after you confirm.
- **Finds past papers and syllabi** and opens them next to the chat.
- **Plans a timetable** from the sections on offer, without clashes.
- **Writes you a page each morning** in the study hub, and an email if you want one.
- **Plays music**, alone or in a room with friends.

You can try the chat without an account. VTOP, uploads, memory and the study hub need one.

## Run it on your computer

You need Node.js 22.12 or newer, pnpm 10 and Docker for the database.

```bash
git clone https://github.com/theg1239/the-everything-assistant.git
cd the-everything-assistant
pnpm install
cp .env.example .env

docker run -d --name assistant-db -p 26257:26257 cockroachdb/cockroach:latest-v25.4 start-single-node --insecure
docker exec assistant-db cockroach sql --insecure -e "CREATE DATABASE assistant; CREATE DATABASE knowledge"

pnpm generate
pnpm db:push
pnpm dev
```

Put a `NEXTAUTH_SECRET` and an `OPENAI_API_KEY` in `.env` first. Then open http://localhost:3000. [Getting started](docs/getting-started.md) covers sign in, the knowledge base and VTOP.

## How it is built

| Part | Uses                                                                                  |
| ---- | ------------------------------------------------------------------------------------- |
| Site | Next.js App Router, React 19 and Tailwind CSS, built for Cloudflare Workers by vinext |
| Chat | AI SDK with OpenAI and Anthropic models                                               |
| Data | CockroachDB through Prisma and Hyperdrive, files in R2                                |
| Live | Durable Objects for limits and listening rooms, Workflows for the overnight pages     |
| VTOP | [cli-top](https://cli-top.acmvit.in) in a private container                           |

```
app/          pages, routes and server actions
components/   what you see
lib/          what it does: chat, VTOP, hub, papers, planner, settings
worker/       the parts that only exist on Cloudflare
services/     the VTOP proxy and other programs that run on their own
public/       course lists, syllabi, placements and pictures
docs/         how it works, and why
```

## Documentation

Start at [docs](docs/README.md). The code has no comments on purpose. The reasons behind it are in the [decision records](docs/adr/README.md).

## Contribute

1. Branch from `staging`.
2. Run `pnpm test`, `pnpm lint:comments` and `pnpm exec tsc --noEmit -p .`.
3. If you change how something works, change its page in `docs/` in the same commit.
4. Open a pull request into `staging`, with a screenshot if it changes what people see.

Found a mistake in an answer? Tell the assistant in the chat, or [open an issue](https://github.com/theg1239/the-everything-assistant/issues).
