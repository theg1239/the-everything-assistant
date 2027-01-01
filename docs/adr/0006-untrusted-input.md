# 0006 Text, files and addresses we did not write

## Why

Answers contain text from models, web pages, VTOP and other students. Chats can be shared. Guests keep their history in the browser, where anyone can edit it.

## Decided

**Requests to the model** (`app/api/chat/lib`)

- The server writes every instruction. `system` messages from a client are dropped, not refused, because old chats contain some.
- Message parts are not checked strictly. Old chats hold shapes the library would refuse, so readers are careful instead.
- Attachments are passed on by address only for exact file types. For any other type the library would download the client's address into the Worker.
- One dead file makes the provider refuse the whole reply, and it stays in the chat. Links that no longer open are left out and named.
- Tools the hub runs directly are a short list, and their input is checked with the tool's own schema first. Everything else needs the model.

**HTML** (`lib/sanitize-html.ts`, `components/safe-html.tsx`)

- `SafeHtml` is the only way to show HTML. The cleaner keeps an explicit list of tags and attributes. Links open only web addresses, pictures only come from known places, and classes are limited to our own.
- It works on text without a browser, so the server and the browser produce the same result.
- `<` before a space or number is text, as in "attendance < 75%", and is escaped before the library sees it. Markers the library leaves behind for unclosed tags are removed.

**Code a model wrote** (`app/hub/sketch/frame.ts`)

- A sketch runs in a frame with its own origin and no network, and the page around it stops it from going elsewhere. If it freezes the tab, a reload shows its description.
- The page hands the sketch its font as bytes, because the sketch cannot fetch one. The sketch starts once the font is ready, so its height is right the first time. Without a font it uses the system's.
- It also says its height once by itself. The browser pauses size watching in a frame that is off screen, so the page used to jump when someone scrolled to it.
- A sketch that asks for a number the student no longer has shows its description, and returns when the number does. It used to print NaN.
- The card starts at the height the writer guessed and only grows. A shorter drawing sits in the middle, because shrinking the card moved everything under it. Nothing is shown in the card until the drawing is ready, then it fades in.

**Answers with parts** (`lib/answers`)

- A part takes one line, with quoted text or JSON in braces. A broken value affects only its own line.
- Suggestions that were not sent stay out of copies and out of the chat's history.

**Uploads** (`app/api/files/upload/route.ts`, `lib/upload-access.ts`)

- The type comes from the first bytes, not from the client. Pictures open in place, PDFs and Word files download, everything else is refused.
- A Word file is a zip, so its contents are checked too. The server reads its text and up to eight pictures and gives those to the model (`lib/word-file.ts`), so every model gets the same thing. The browser used to draw the pages and send a PDF, which turned the text into a picture. The old `.doc` format is refused with a hint to save it again.
- The size is checked before the body is read, because reading it holds all of it in memory.
- A signed address is added only when the model provider needs the file. Chats and shares keep the address that needs a session (`lib/ai.ts`). Files under `temp/` go after 31 days.

**Addresses people type in** (`lib/mcp-url-policy.ts`, `lib/mcp-server.ts`)

- Only https to public hosts, checked in every notation a browser accepts, and without credentials. Routing, identity and cookie headers are removed. Redirects are not followed and a server cannot move the connection to another host.
- Where DNS is available the resolved address is checked too. Workers cannot reach private networks.
- At most five servers per request, and ten seconds for each to answer. A long stream may stay open after that.

**Guests**

- Text and the results of finished public lookups survive the move into an account (`lib/guest-import.ts`). A lookup outside `GUEST_TOOLS`, an unfinished one or one over 100,000 characters is dropped. Links in it pass the same checks as any other answer when it is drawn.
- IPv6 guests are counted by network, after the address is written in its one standard form.

**Server actions** (`lib/action.ts`)

- Actions are public addresses. Each one checks the session, the input and the limit, in that order, and scopes every query to the person. Without an admin address, nobody is an admin.

**Elsewhere**

- Feedback may become a public issue, so the sender is a keyed hash, not a name.
- A live connection is accepted only from our own page, because browsers let any site open one.
