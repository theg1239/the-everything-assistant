# 0001 Running on Cloudflare Workers, and releases

## Why

The site moved from a Node host to Cloudflare Workers. One isolate serves many requests, but a socket or a promise belongs to the request that made it. A database pool shared between requests works once and then hangs the next one.

## Decided

**Requests own their connections**

- Anything that holds a socket or pending work goes through `requestResource()` (`lib/request-resource.ts`). Node may reuse a process pool, a Worker may not.
- `memoizeAsync` (`lib/static-data.ts`) keeps parsed data for the isolate and shares a load in progress only inside one request.
- `lib/prisma.ts` exports one stable object, because NextAuth holds on to it, and looks up the real client on every call.
- The Worker build replaces `lib/runtime.ts` with `worker/runtime.ts`, matched by that exact import path.
- A request's resources close when the last streamed chunk leaves, not when the handler returns (`worker/index.ts`, `worker/lifetime.ts`). `after()` tasks register as the stream closes and may add more, so both that queue and `app/api/chat/lib/background.ts` drain until empty. `createBackground` must be called inside the route handler. Outside a request the tasks still run, without `waitUntil`.
- A stop button can reach a different isolate from the reply it stops, so `app/api/chat/lib/turn.ts` checks the row.
- The VTOP session id of one operation travels in `AsyncLocalStorage` (`lib/vtop-session-id.ts`). Passwords never do.

**Where it runs**

- The Worker runs beside the database in Mumbai (`placement` in `cloudflare.config.ts`), not beside the visitor. A reply needs about ten queries before the model is asked, and from Europe each one cost over a tenth of a second. The visitor now crosses that distance once. Pictures and scripts still come from the nearest location. If the database moves, move this too.
- Touching the message box asks `GET /api/chat`, at most every 45 seconds (`lib/get-ready.ts`). It signs in, reads the settings and wakes the counter of messages without counting one. From cold those took 700 ms of every question, and saving the question only 30 ms.
- Cloudflare puts a counter to sleep after 10 seconds, so the message box used to wake it for nothing when somebody typed for longer, and waking it again took about 300 ms of most questions. A pending timer keeps the message counter and the second step's record awake for 50 seconds after each use (`worker/access-state.ts`), a little longer than the message box waits before asking again.
- What the model needs is read while the limits are checked and the question is saved (`app/api/chat/route.ts`). The first step of each reply records in `token_usage.meta.waits` how many milliseconds had passed when the student was signed in, allowed, and the question saved, when the model was asked and when it answered. A slow reply can then be blamed on the right part.

**Node only pieces**

- The Worker has no `public/` folder on disk. `lib/scrapers/placement-scraper.ts` reads the file on Node and fetches it elsewhere.
- A Worker refuses the fetch option `redirect: 'error'` and throws. `lib/fetch-direct.ts` asks for `manual` and refuses the redirect itself. Use it wherever a file must come from the address we checked.
- `lib/mcp-server.ts` reaches `node:dns` with `getBuiltinModule`, so bundlers do not try to resolve it.
- Zod's compiler tries `Function()`, which the page's policy blocks. `instrumentation-client.ts` turns it off.
- React Compiler is switched on in `vite.config.mts`. The Next option does nothing in this build.

**What the Worker adds**

- Every page, payload and API answer is marked private. Assets do not pass through the handler. Public lookups cache only their data (`lib/public-lookup.ts`).
- Requests go to https on www, because passkeys and sign in cookies belong to that address.
- The client address comes from `CF-Connecting-IP`, which Cloudflare overwrites. Elsewhere the nearest proxy hop is trusted, never the first one a client wrote (`lib/client-ip.ts`).
- Rate limit counters read and write without an `await` in between (`lib/access-state.ts`). Their alarm moves only when it fires, so a busy counter does not rewrite it. `lib/access-store.ts` keeps its Node store on the global object, since Next runs routes and pages in separate module graphs.

**Configuration**

- `cloudflare.config.ts` lists the optional secrets that exist by name, because the deploy checks every declared one. Values never appear in it.
- Local modes use placeholder ids. They must never be released.
- `NEXT_PUBLIC_*` values are read when building.
- Uploads always stay in their own bucket. A shared page cache would get another one.

**Releases and open tabs**

- Each release renames changed files, and tabs opened earlier still ask for the old names. `scripts/keep-assets.mjs` carries last week's files forward, between `cf build` and `cf deploy`. It tries each file three times and stops if it cannot read which files are live, because going on would break every open tab. When the site itself is down, `SITE_IS_DOWN=1` skips the older files so a fix can still ship.
- For a while after a release one location can serve the new page while another still runs the old version, which has never heard of the new files. `worker/new-files.ts` answers a missing file with a redirect to itself a second later, eight times at most, so the browser waits for the file instead of showing a page without styles.
- `scripts/check-release.mjs` loads every new file from outside after each release.
- A page that asks for a script that is gone loads itself again, once (`app/layout.tsx`).
- Pictures in `public/` have no hash in their name, so they get a week of caching and a long stale window. `next.config.ts` and `public/_headers` say the same thing. Old picture names redirect, because links and older posts still use them.
- A page fetched early lives 30 seconds at most, in case another device changed the chat. After a chat changes `lib/saved-pages.ts` drops the saved copies, and chats are fetched early only when that is possible. It reaches into vinext for this, because there is no public call, and `tests/saved-pages.test.ts` fails if an update moves it.

## What follows

`scripts/check-worker.mjs`, `check-dream.mjs` and `check-access-state.mjs` run the same runtime as the build, and call each path twice, which is what exposes a pool that outlived its request.
