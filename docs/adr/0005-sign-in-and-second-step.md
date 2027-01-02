# 0005 Sign in, second step, limits

## Why

An account holds university records. Some ways in prove less than others, and the second step has to hold on the server, not only on the screen.

## Decided

**Ways in** (`lib/auth.ts`, `lib/email-sign-in.ts`)

- Accounts are never joined because the email address matches. Google must say the address is verified.
- Someone who first came in with an emailed code may use Google later with the same address, because Google runs that mailbox. NextAuth looks the account up again after the check and finds it.
- Spotify only links to an account that is already signed in and past its second step. Its addresses are not verified, so it can never create an account or start a session.
- Nothing links to a session that has not passed its second step.
- An emailed code works only in the browser that asked for it, which holds a ticket in a cookie. It also counts as the second step for people whose second step is email. Everyone else is still asked.
- Asking again too soon keeps the code already sent. A whole campus shares one network, so the limit per network only stops a flood.
- Sign in codes have their own daily ceiling, so they cannot use up the rest of the email.
- Phones often reload the page while someone reads their mail, so it comes back at the code. The address and the time it was asked sit in a ten minute cookie that only the sign in page gets (`lib/sign-in-request.ts`), so the server draws the code form at once. A page restored by the back button starts clean.
- A return address is read the way a browser reads it, because browsers drop tabs and newlines and treat `\` as `/` (`lib/safe-return-path.ts`).

**The second step is decided on the server** (`lib/session.ts`, `lib/mfa-state.ts`, `lib/mfa-challenge.ts`)

- `auth()` treats a session that has not passed as signed out. Everything uses it. Only the challenge itself uses the call that also returns pending sessions.
- The record is tied to a hash of the session cookie and lives as long as the session. No store, no cookie, a broken record or any error all mean not verified.
- The browser is told which kind of step to show and nothing else is trusted from it. The root layout passes the pending session down so the challenge appears without bouncing through sign in.
- Deleting the account or turning the step off needs a check from the last ten minutes.
- When it passes, the page loads fresh. Refreshing in place would show the page behind the challenge first.

**Codes**

- Attempts are counted before the code is checked, so parallel guesses do not get past the limit. There is a limit per person and address, and one per person overall. A success resets only the first.
- An authenticator code is accepted once, and never at or before the last accepted time (RFC 6238 5.2). One step of drift is allowed.
- Older authenticator secrets are 10 bytes. The library asks for 16, so checking accepts the old length. New ones are 20.
- Broken codes throw in the library and count as wrong.
- Backup and email codes are stored as keyed hashes, so a leaked database is not enough to guess them. Older plain hashes still work and disappear when used. A backup code is removed only if the list is unchanged, so it cannot be used twice.
- Passkey challenges are kept per session and used once.
- If setup succeeded but the last note failed, the recovery codes are still shown.

**Deleting an account**

- Files go first. If that fails the account is still there and deletion can be tried again.

**What is not logged**

- Database and email errors can contain the session or the message, so only a short reason is written.

**Limits** (`lib/access-state.ts`)

- Each window counts on its own, also when another one refuses. A refusal never makes the wait longer.
- Email scanners open every link, so opening an unsubscribe link only asks (`app/api/hub/mail/route.ts`).
