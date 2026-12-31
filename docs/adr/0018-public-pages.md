# 0018 Public pages open on a campus building

## Decided

- **Each public page opens on one building at dusk, with its title in the sky.** The mess menu opens on the canteen and past papers on the library. The building's colour tints the sky, and the phone's status bar takes the same colour. The rest of the page stays on the plain dark or light ground so it is easy to read.
- **One shell draws it.** A page gives `PublicShell` a place, a title and a note. `components/public/scene.tsx` lists the places.
- **The header shows six pages and marks the current one.** Below laptop width it becomes a menu with every page. The footer has the same list, from `components/public/site-pages.ts`.
- **The tool comes first, and answers sit beside it.** Someone who searched for a calculator should be able to use it without scrolling.
- **Guides start with their numbers.** Then come the sections, with a list of them alongside on a wide screen. A figure is drawn only when it explains faster than the sentence, such as the evening gate times or the grade curve.
- **Every page has a question box.** What someone types there is waiting in the chat when it opens, and they send it themselves.
- **No stars in light mode or on phones.** They sat between the letters of the title and looked like dust.
