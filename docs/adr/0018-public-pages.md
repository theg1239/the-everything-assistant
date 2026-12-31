# 0018 Public pages open on a campus building

## Decided

- **Each public page opens on one building at dusk, with its title in the sky.** The mess menu opens on the canteen and past papers on the library. The building's colour tints the sky, and the phone's status bar takes the same colour. The rest of the page stays on the plain dark or light ground so it is easy to read.
- **One shell draws it.** A page gives `PublicShell` a place, a title and a note. `components/public/scene.tsx` lists the places.
- **The header is one bar that stays in reach.** On a wide screen it shows six pages, and a highlight slides to the one under the pointer and back to the current page. The menu button unfolds the same bar into a list of every page, on every screen size. The footer has the same list, from `components/public/site-pages.ts`.
- **A page heading is one line.** Its size comes from the length of the title and the width it has, so a long course name gets smaller and does not wrap. Keep a title under about 24 characters and its note under about 42. The longer wording that search engines need goes in the page's title tag.
- **Nothing sits above a heading.** The ways back, "all guides" and "all courses", are at the end of the list they belong to.
- **The tool comes first, and answers sit beside it.** Someone who searched for a calculator should be able to use it without scrolling.
- **Guides start with their numbers.** Then come the sections, with a list of them alongside on a wide screen. A figure is drawn only when it explains faster than the sentence, such as the evening gate times or the grade curve.
- **Every page has a question box.** What someone types there is waiting in the chat when it opens, and they send it themselves.
- **No stars in light mode or on phones.** They sat between the letters of the title and looked like dust.
- **A component that brings its own stylesheet must start with an HTML element.** The build puts the stylesheet's link next to that component. When the first one on a page was a drawing, the link landed inside the `svg` and the browser ignored it, so whole pages lost their styles. `Hero` is exported directly for this reason, and `scripts/check-release.mjs` looks for it.
