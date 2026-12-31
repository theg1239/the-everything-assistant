# Services

Programs in `services/` that run on their own. Each has a readme with its settings.

| Folder                                                   | What it does                                          | Running now |
| -------------------------------------------------------- | ----------------------------------------------------- | ----------- |
| [`proxy-service`](../services/proxy-service/README.md)   | Reads and writes VTOP for the app                     | yes         |
| [`papers`](../services/papers/README.md)                 | Portal to add past papers to our archive              | by hand     |
| [`ffcs-extension`](../services/ffcs-extension/README.md) | Browser extension that saves the course list as a CSV | by hand     |
| [`discord`](../services/discord/README.md)               | Discord bot                                           | no          |
| [`wa-bot`](../services/wa-bot/README.md)                 | WhatsApp bot                                          | no          |
| [`deep-search`](../services/deep-search/README.md)       | Saves student forum threads to a database             | by hand     |
| [`codex-proxy`](../services/codex-proxy/README.md)       | Runs Codex for each user over HTTP                    | no          |

The Discord bot, the WhatsApp bot and the Codex proxy are kept and tested, but the site does not use them. The app imports nothing from this folder, and none of them import from the app. The only shared file is `hub-capabilities.json`, which the proxy's image includes.

## VTOP proxy

Port 3001 on your computer. In production it is a container behind the Worker `vtop-proxy`. See [VTOP](vtop.md#the-proxy).

```bash
cd services/proxy-service
npm install
cp .env.example .env
npm run dev
```

Set `BINARY_PATH` to `test/fixtures/fake-cli-top.js` to work without VTOP.

## Papers portal

An upload form for exam papers. It joins photos into a PDF, reads the course, exam and year with a model, stores the file and adds a row to the archive. The app reads that archive through a role that cannot write.

## Working on a service

They use npm, not pnpm, and have their own lockfiles. CI runs every service's checks on each push. The bots refuse requests without their shared secret. [ADR 0015](adr/0015-student-notes.md) and [ADR 0016](adr/0016-bots-and-helpers.md) have the reasons.
