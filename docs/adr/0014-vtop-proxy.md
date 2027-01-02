# 0014 The VTOP proxy

## Why

`services/proxy-service` runs cli-top, a command line program, for the app. Its readme describes the API. This record says why it works the way it does.

## Decided

**The container** (`cloudflare/worker.js`)

- Container time is not covered by the account's spending cap, so only a caller with the key can start it. Health is answered without it.
- One fixed name means one container. Signed downloads live on its disk, so a stopped container has none and says so.
- It is asked to start in Asia, because VTOP is in Vellore and one answer takes ten or more pages in a row. It first ran where every page cost 177 ms of travel. Cloudflare treats the place as a wish, so `/stats` says where it ended up. Only a new name is placed again.
- A release leaves the old container running. The first request after it replaces the container.
- The process can run before its port is open, so the Worker asks until it answers. The first start after a release took 30 seconds, because the image has to be copied there, so open `/stats` once after releasing.
- The container accepts only plain http, and `X-Forwarded-Proto` carries the real scheme.

**Nothing is guessed** (`src/catalog.js`, `src/service.js`)

- Flags are on a list per command and checked before the program sees them. A value that starts with `-` is refused, because cli-top would read it as a flag.
- A search with several matches returns all options in their original order. This keeps the same ids without another visit. Asking for semester `list` returns the real options.
- A listing always stops for a choice. Even a single course or teacher must match before the app can use its files. Other tasks may take a single option automatically.
- The proxy rejects unknown flags. Only aliases that map to a supported argument are accepted.

**Results**

- The CLI knows which request failed. It reports a refused login, a locked account, a captcha failure or an outage separately. Only the first two pause visits. A failed home page says nothing about the password.
- VTOP sends a refused login to its error page. If the words there are new to us, the login still counts as refused (`login_failed`). It is never tried again by itself, because repeated tries lock the account.
- Form errors carry a field and any choices. Tables carry their own headings and marks include the course and total. Text is for display.
- The proxy ships first. It keeps display text and adds schema 2 to structured results. Saved pages without a version still need the old text reader until the next successful sync.

**Speed**

- cli-top fetches its off switch before every command. The proxy fetches it on a timer and serves it to its own runs over loopback. What the document says still applies, a little later at most. When the site does not answer, a run is told so at once and behaves as it would have on its own, with registration off. Each run used to wait for the closed site twice.
- Reads go through a cache, then join an identical read in progress, then wait in line. Only temporary failures are tried again.
- A sync answers from the cache first and reads the rest in one login, one record at a time, and sends each as soon as it is read. If the caller leaves, the record being read gets five seconds to finish and the next one is not started, so the login survives. Where the first list is the data, stopping at the choice counts as success.
- A student's login is kept for 14 minutes after the last read, 45 at most, and every read, sync and task for them uses it. Most questions then need no sign in. It is found by a keyed hash of the username and password, and only VTOP's cookies stay in memory. A submission never uses a login that has rested for a minute, because it cannot be sent again if the login turns out to be gone.
- The login that rested longest is given up when somebody else needs the place.
- `/stats` keeps how long each page took in the last 20 visits, in memory. It holds the command, page address, time and status, never who it was for or what they asked.

**Files** (`src/files/store.js`)

- Downloads move out of the run's folder under a random id. The signed address is the permission and it expires. The list is in memory, so the folder is emptied at start. Links inside a download folder are ignored.
- A sync never returns files.

**Tokens** (`src/workflow/token.js`)

- HTTP callers send the login over HTTPS. For MCP, OAuth stores credentials encrypted in memory with a process key and binds them to the client. The caller gets an opaque token. Restarting clears these grants.
- An unfinished task travels as a sealed token with its checked flags, its options and who it belongs to. Any instance can continue it after a restart.

**Closing down**

- Running programs are stopped with a short grace period and then ended. Sockets still open after that are dropped.

**Access**

- Requests are counted per student, not per address. The app calls from one address, so counting addresses made all students share one limit. Callers without the key are still counted by address.
- Without a key every protected address answers 503. The switch that turns this off works only outside production.
- For the MCP server, unknown clients are not registered during sign in unless that is switched on with a list of addresses. Redirects need https, or loopback for programs on the same computer. There is no default consent secret. A refresh token works once.
