# 0008 Pages that load fast and do not move

## Why

Most students use a phone on a shared network. Two things make the site feel slow: code that is not needed yet, and content that jumps.

## Decided

**Load late**

- The player, news, settings, search, sharing and the second step are separate files, fetched when wanted or when the browser is idle (`app/_components/deferred-widgets.tsx`). Analytics starts after the page works.
- Code colouring and diagrams load with their first use, maths when the text may contain it (`lib/streamdown-config.ts`). The server's build leaves out code colouring and diagrams (`lib/browser-only.ts`), because they only draw in the browser and made every cold start load three times as much. On the server the page waits for maths so both sides agree. In the browser the text shows first.
- The server draws the second step itself, because the session already says which kind to show.
- The second step's status is fetched while its code downloads, and that copy is used once, within ten seconds.
- A page is drawn from the last switches this place saw and looks for newer ones behind the answer. Asking the database first held every page back by up to a second. Anything that enforces a rule reads the current ones.
- A field that focuses itself is not a reason to load the renderer.
- Small things load with the chat: the parts of an answer and the cards came to 9 KB. Each used to arrive after the words around it, so the answer grew while it was being read. The answer renderer is 60 KB and still comes on its own, and the server's words stay until it is there.
- A stylesheet belongs to the page or the layout, not to a card. A boundary whose content brings its own stylesheet is always sent separately and shown late.

**Show a page once**

- A saved chat is read before anything is sent, and its messages are read while the sign-in is checked. React keeps a loading screen for at least 300 ms once it has been painted, so sending one first made every chat slower and blink. A page that can take longer, such as the study hub, sends its loading screen first.
- That loading screen is a `Suspense` inside the page. The framework wraps the page in a `loading.tsx` twice, and the second wrap waits another 300 ms. The control room has no loading screen: the tab lights at once and the old page stays until the new one is ready.
- Nothing above the page may change while it starts. React throws away the server's words wherever a context above them changes too early, and shows the loading screen again. So the sidebar (`contexts/sidebar-context.tsx`) and the open papers (`lib/stores/pdf-dock.ts`) are stores that only their readers follow, and the chat hands down callbacks that stay the same (`hooks/use-steady.ts`).
- News is passed down as a promise and read by the browser, because a boundary for it took the first turn and the chat waited behind it.
- A chat keeps each VTOP card as it was when it was written. The server swaps in the current one before it sends the chat (`withCurrentCards` in `lib/vtop-task.ts`), because a card that checked for itself changed size under the reader. An expired request says so and nothing else.

**Open sheets at their own size**

- `useEarly` fetches a sheet's code once the page is idle and hands it over as a plain component. Lookups, settings, chat search, sharing, linking VTOP and the player use it. A part React has to wait for appears 300 ms late, a loading screen inside a sheet makes it open small and jump, and sending all of it with the page made the hub a tenth heavier.
- The tour waits for someone who has not seen it, or asks for it, so nobody else downloads its drawings. Someone who starts before it arrives is left alone and sees it next time.
- The share sheet previews the messages the chat already has. Only the link, and messages older than the first hundred, are waited for.
- `Steady` never goes below the height its class asks for, so a short message does not shrink a sheet.

**Redraw little**

- Typed text lives in a store outside React, one per chat, so a key press redraws the composer and not the chat. The same goes for the song's clock.
- Messages that did not change keep the same object, so only the one being written is redrawn. Components read the library's own message and never change it. Bubbles are keyed by id.
- Updates are slowed only after the first readable words, because the library's first notice can be an empty one.
- Sidebar rows are remembered, so opening a chat redraws two.

**Agree between server and browser**

- The session, the sidebar's state and the first page of chats come with the document. An open sidebar arrives full, a closed one fetches when idle.
- Greetings use campus time and change once an hour.
- People type before the page is ready. Fields start from what is in them, not from an empty value (`lib/hydration-safe.ts`). The early text is published after the first render, and a form that is sent early does not reload the page.
- The sidebar cookie's name lives outside the client file, so the server reads the real string.

**Keep still**

- Everything that can change size holds its largest: `Steady` keeps the tallest height at a given width, problem lines are always there or take the place of the note above the button, and suggestions have their space reserved.
- A quiz is the exception. Room kept for an answer nobody has given yet looks like a hole, so the explanation opens under the options, and only after a tap.
- Attendance rows open on their own, because closing another would move the one being pressed. The paper buttons are counted over every paper, not the chosen exam.
- Waiting lines appear after a moment, so quick answers never flash.
- Showing earlier messages keeps what was on screen in place.
- Links to files keep their number when a list is filtered.

**Layers and phones**

- The back button closes the top layer first (`useLayerHistory`). React rehearses effects in development, so the first history entry waits for the second run.
- Searching chats on a phone hides everything in the drawer but the search box and the results, because the keyboard leaves little room. It lasts until the search is cleared or the drawer closes, so nothing moves under a tap.
- On a phone the sidebar is a drawer and starts closed. Narrowing a window puts it away and widening brings it back.
- iOS keeps the page's height while the keyboard is open, so `components/mobile-viewport-fix.tsx` follows the visible height and how far Safari pushed it down. It only does so while someone is typing. Otherwise the browser's own `100dvh` applies, which also follows page zoom. It measures again a moment later, because Safari settles late. Long pages keep their place.
- While a sent question is edited on a phone, the normal composer is away. While songs are searched, the artwork and controls are.
- While someone types, a button in the same form or in the music sheet does not take the focus. The keyboard would close, the page would move and Safari would drop the tap. Sheets sit above the keyboard.
- A swipe opens the sidebar when it starts just inside the edge and no layer is open, unless it starts on something scrolled sideways, such as a wide table. The edge itself belongs to Safari's back gesture. Going to another page closes the sidebar on a phone.
- The building on the sign in page goes when the visible height gets short, not when a field is focused, so it stays for people with a real keyboard.
- Turning the phone, or any other change of width, keeps the line being read at the top, or the end of the chat when that was in view (`components/chat-interface.tsx`).
- A diagram in an answer stays still, so a swipe or the wheel over it scrolls the chat. Moving and zooming it happen in full screen.
- Code in an answer is shown whole and without line numbers, so nothing scrolls inside the chat on a phone.
- The end of a suggested sentence that does not fit in the field is cut, so it never lies over the buttons.
- A sheet that opens without a tap on a button, such as news, takes the focus itself. Otherwise its first button got a bright ring nobody asked for.
- A layer grows from the click that opened it. Keyboard clicks have no place, so theirs open still.

**Small platform facts**

- A course name inside a sentence is not a native button, because a button does not wrap.
- The native date picker covers its pill, so the date can be written the way people say it.
- Private windows refuse storage. Every use of it is allowed to fail, and the page works until it is closed.
- Every dropdown is `components/ui/select.tsx`. A native select is as wide as its longest option, which left the arrow far from a short label. The leave form keeps a native one, because the browser checks its required fields.
- Sign in and linking VTOP check their own fields and say what is wrong in the page. The browser's own bubble covers the button and looks different everywhere.
