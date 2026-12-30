# 0004 Storing VTOP passwords

## Why

The app needs a student's VTOP password to read their records at night. It used to live in browser cookies that belonged to nobody, which on a shared computer meant the next person.

## Decided

**On the server, encrypted** (`lib/vtop-credential-crypto.ts`, `lib/vtop-credential-store.ts`)

- AES-256-GCM with WebCrypto, so the same code runs on Node and on Workers.
- The user id and username are part of the authenticated data. A row copied to another account does not open.
- `keyVersion` is a fingerprint of the key. Rotation needs only the previous key in the environment, and a wrong key is noticed at once. A row under the previous key is written again under the current one when it is read, unless a newer save got there first.
- Production without a key refuses to work. Development derives one from `NEXTAUTH_SECRET` and says so. A failed load is tried again on the next call.
- A row that cannot be opened is kept, so a wrong key can be put right.
- Key bytes and passwords are wiped from their buffers after use.
- The password never goes back to a browser. The browser knows only whether an account is linked and its username.
- The store is for server code only, and imports Prisma late so tests never open a database.

**What the form accepts** (`lib/vtop-credential-schema.ts`)

- VTOP lets people choose their username, so the pattern only keeps out unsafe input. It must match the one in `services/proxy-service/src/config.js`.
- The password is not trimmed.

**Moving old cookies**

- The two old cookies are read once, on the server, and then expired. Signing out expires them too.
- They are imported only when the cookie is newer than the account and younger than its 90 days, allowing five minutes of clock difference, and never over a saved login. On a shared computer an older cookie belongs to somebody else.
- The old format carries no signature, so the padding must be exact before a password is believed.
- Cookies cannot be changed while a page renders. The next call to the API clears them then.
- On a network error the cookies stay for another try. When signed out they go.

**In the proxy** (`services/proxy-service`)

- Each run gets its own folder as home, a fixed list of environment variables, and nothing from another student. The folder is deleted afterwards.
- Saved results are shared only between callers with the same user and the same password.
- Logs never hold passwords, arguments or what the program printed.
- The Security section of `services/proxy-service/README.md` describes how the password reaches the program.
