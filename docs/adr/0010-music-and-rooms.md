# 0010 The player and listening rooms

## Decided

**One player** (`components/music/screen.tsx`, `lib/listen/youtube.ts`)

- One YouTube frame plays every song. A browser that allowed the first allows the rest. It stays mounted while the panel is closed.
- It loads the first time music is wanted and keeps playing between pages.
- Browsers may refuse sound nobody pressed for. The song then shows as paused. That is also why an invite needs a press.
- Until a song has made a sound its cover hides YouTube's own buttons.
- YouTube reports 0 while a video is cued or loading, so the saved place is kept until it plays. Some browsers start a cued video on seek, so a paused one is cued again instead.
- Headphones pause the video itself, and so does changing songs for a moment. Only the first counts as a pause.
- A missing cover comes back as a tiny grey picture, which is how it is recognised.
- 400, 401, 403 and 404 from YouTube mean private, gone or not allowed here. Such songs are left out of search.
- Lyrics are searched with a cleaned title, since video titles say more than the song's name.

**The list** (`lib/stores/useMiniPlayerStore.ts`)

- Shuffle leaves out songs heard lately until the rest had a turn. Playing the same song again starts it over.
- Saved state from before version 1 kept the song by its place in the list and is converted.

**Rooms** (`lib/listen/room.ts`, `worker/listening-room.ts`)

- A room is one queue and one clock. The same function computes the next state in the room and in every browser, so a press shows at once and the room's answer corrects it. An unchanged room still answers.
- Skipping names the song being left. Thirty browsers reaching the end together skip once.
- Requests play before the songs the room started with. A song that ended goes to the back, so a room never runs dry.
- Each browser measures the server's clock and trusts the quickest answer. A jump aims ahead by the time loading takes.
- Joining uses a ticket that works once. A dropped connection keeps the last known room on screen and joins again.
- A room sleeps between messages and pauses when the last person leaves. Pings are answered without waking it.
- An invitation opens without an account and shows the song. Names and pictures of the people inside appear only after signing in.
- Rooms need the Worker. Elsewhere `getRoom` returns nothing and `worker/rooms.ts` replaces it in the build.
- In a room, one set of controls moves everybody, and a song nobody queued waits its turn.
