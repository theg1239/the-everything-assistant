# 0014 The VTOP proxy

## Why

`services/proxy-service` runs cli-top, a command line program, for the app. Its readme describes the API. This record says why it works the way it does.

## Decided

**The container** (`cloudflare/worker.js`)

- Container time is not covered by the account's spending cap, so only a caller with the key can start it. Health is answered without it.
- One fixed name means one container. Signed downloads live on its disk, so a stopped container has none and says so.
- A release leaves the old container running. The first request after it replaces the container.
- The process can run before its port is open, so the Worker asks until it answers.
- The container accepts only plain http, and `X-Forwarded-Proto` carries the real scheme.

**Nothing is guessed** (`src/catalog.js`, `src/service.js`)

- Flags are on a list per command and checked before the program sees them. A value that starts with `-` is refused, because cli-top would read it as a flag.
- When cli-top asks for a choice, the caller gets every option in its order and answers with an id. Only a single option is taken without asking.
- Old spellings of a flag are accepted at the edge and turned into one name.

**Speed**

- cli-top fetches its off switch before every command. The proxy fetches it on a timer and serves it to its own runs over loopback. What the document says still applies, a little later at most. Without a recent copy each run fetches it itself.
- Reads go through a cache, then join an identical read in progress, then wait in line. Only temporary failures are tried again.
- A sync answers from the cache first and reads the rest in one login. Where the first list is the data, stopping at the choice counts as success.
- A finished task gives up its session when somebody else needs the place.

**Files** (`src/files/store.js`)

- Downloads move out of the run's folder under a random id. The signed address is the permission and it expires. The list is in memory, so the folder is emptied at start. Links inside a download folder are ignored.
- A sync never returns files.

**Tokens** (`src/workflow/token.js`)

- An unfinished task travels as a sealed token with its checked flags, its options and who it belongs to. Any instance can continue it after a restart.

**Closing down**

- Running programs are stopped with a short grace period and then ended. Sockets still open after that are dropped.

**Access**

- Without a key every protected address answers 503. The switch that turns this off works only outside production.
- For the MCP server, unknown clients are not registered during sign in unless that is switched on with a list of addresses. Redirects need https, or loopback for programs on the same computer. There is no default consent secret. A refresh token works once.
