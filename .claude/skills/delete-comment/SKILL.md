---
name: delete-comment
description: Remove code comments the way this repository does it. Sorts each comment as a tautology, stale, an excuse or a decision, then deletes it, files an issue, or moves it to docs/adr. Use for /delete-comment, when `pnpm lint:comments` fails, or when asked to clean up comments in a file, folder or diff.
---

# Delete comments

Code here carries no comments. `pnpm lint:comments` fails when a file has more than `scripts/comments.json` allows, and those numbers only go down.

The argument is a file, a folder or `file:line`. Without one, use the files changed on this branch.

## 1. List

```sh
node scripts/comments.mjs list <paths>
```

Tool directives such as `@ts-expect-error` and `eslint-disable-next-line` are not listed and stay.

## 2. Sort

Read the code around each comment, not only its text. Give every comment one kind.

| Kind      | It                                                                                                      | Then                      |
| --------- | ------------------------------------------------------------------------------------------------------- | ------------------------- |
| Tautology | says what the code already says                                                                         | delete                    |
| Stale     | names code, versions or behaviour that is gone                                                          | delete                    |
| Excuse    | lets a workaround stay: a sleep, a cast, an empty catch, a second format, a private API, a copied value | delete and file an issue  |
| Decision  | records a choice someone would undo by mistake                                                          | move to a decision record |

- If a better name says it, rename instead and call it a tautology.
- An excuse that also explains an outside limit nobody here can fix is a decision.
- Search the whole repository, `hooks/` and dynamic imports included, before calling code dead.

## 3. Decisions

Add a line to the record in `docs/adr` that covers the subject, and name the file it is about. Start a new record only for a new subject, and add it to `docs/adr/README.md`. How to run a script goes in `docs/scripts.md`.

Do this before deleting anything.

## 4. Excuses

Look for an open issue first: `gh issue list --state open --search "<words>"`. Group comments with the same cause into one issue. Say what the code does now, why that is a problem, what done looks like, and which files.

The repository is public. Leave out personal data, secrets and anything that would help an attack. Tell the user about those directly.

If the fix is as small as the issue, make the fix.

## 5. Delete and check

```sh
node scripts/comments.mjs delete <paths or file:line>
node scripts/comments.mjs lower
node_modules/.bin/prettier --check <files>
node_modules/.bin/tsc --noEmit -p .
pnpm lint:comments
NODE_ENV=test pnpm test
```

Never raise a number in `scripts/comments.json` to make the check pass.

## 6. Report

Say how many of each kind there were, which records changed, the issue links, and how many lines went.
