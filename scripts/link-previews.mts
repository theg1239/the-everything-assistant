/**
 * Draws the pictures chat apps show under a link, and the street at the foot of our emails,
 * from the app's own campus drawing.
 * CHROME=/path/to/playwright-core node_modules/.bin/tsx scripts/link-previews.mts
 */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { build } from 'vite'
import { paper } from '../lib/email/layout'
import { previews } from '../lib/link-preview'

const entry = process.cwd() + '/link-previews.tsx'
const result = await build({
  configFile: false,
  logLevel: 'error',
  define: { 'process.env.NODE_ENV': '"production"' },
  build: { write: false, lib: { entry, formats: ['iife'], name: 'previews' } },
  plugins: [
    {
      name: 'entry',
      enforce: 'pre',
      resolveId: id => (id === entry ? id : undefined),
      load: id =>
        id === entry
          ? `
      import { renderToStaticMarkup } from 'react-dom/server'
      import { CampusWalk } from './components/campus-walk'
      window.draw = (stop, title, large) => {
        document.body.dataset.stop = stop
        document.body.innerHTML = renderToStaticMarkup(
          <>
            <CampusWalk at={stop} />
            <h1 data-large={large || undefined}>{title}</h1>
            {!large && <p>the everything assistant</p>}
          </>
        )
      }`
          : undefined,
    },
  ],
})
const files = [result].flat().flatMap(built => ('output' in built ? built.output : []))
const script = files.map(item => (item.type === 'chunk' ? item.code : '')).join('')
const styles = files.map(item => (item.type === 'asset' ? String(item.source) : '')).join('')
const css = readFileSync('styles/globals.css', 'utf8')
const colours = [/:root \{[^}]*--background[^}]*\}/, /\.dark \{[^}]*--background[^}]*\}/]
  .map(theme => css.match(theme)![0])
  .join('')

const page = `<!doctype html><html class="dark"><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@300;400&display=block" rel="stylesheet">
<style>${colours}${styles}
body > div > svg:last-of-type { height: 70% }
body:not([data-stop=road]) > div > div { left: 1096px; top: 48px; width: 52px; height: 52px; margin: 0; translate: none; scale: 1 }
body > div:has(+ [data-large]) > div { top: 208px !important }
* { margin: 0; animation: none !important; transition: none !important }
body { position: relative; width: 1200px; height: 630px; overflow: hidden; font-family: Geist; text-align: center; color: hsl(var(--foreground)) }
h1 { position: absolute; inset: 44px 0 auto; font-size: 112px; font-weight: 300; line-height: 1.1; letter-spacing: -.045em }
h1[data-large] { top: 60px; font-size: 104px }
p { position: absolute; inset: 170px 0 auto; font-size: 32px; font-weight: 400; letter-spacing: -.02em; color: hsl(var(--muted-foreground)) }
</style><body><script>${script.replaceAll('</script', '<\\/script')}</script>`

const { chromium } = createRequire(import.meta.url)(process.env.CHROME!)
const browser = await chromium.launch({ channel: 'chrome' })
const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await tab.setContent(page, { waitUntil: 'networkidle' })
for (const [name, { stop, title }] of Object.entries(previews)) {
  await tab.evaluate(
    ([stop, title, large]: unknown[]) => (globalThis as any).draw(stop, title, large),
    [stop, title, name === 'home']
  )
  await tab.evaluate(() => document.fonts.ready)
  await tab.screenshot({ path: `public/previews/${name}.png` })
}

const street = await browser.newPage({
  viewport: { width: 560, height: 300 },
  deviceScaleFactor: 2,
})
await street.setContent(page, { waitUntil: 'networkidle' })
for (const theme of ['light', 'dark'] as const) {
  await street.evaluate(
    ([theme, paper]) => {
      document.documentElement.className = theme
      ;(globalThis as any).draw('road', '')
      const campus = [...document.querySelectorAll('svg')].at(-1)!
      const [left, width, top] = [762, 1274, 18]
      for (const shape of [...campus.children] as SVGGraphicsElement[]) {
        const box = shape.getBBox()
        const at = shape.transform.baseVal.consolidate()?.matrix
        const from = (at?.e ?? 0) + box.x * (at?.a ?? 1)
        const to = from + box.width * (at?.a ?? 1)
        if (from < left || to > left + width || shape.querySelector('circle[r="2.2"]'))
          shape.remove()
      }
      campus.setAttribute('viewBox', `${left} ${top} ${width} ${300 - top}`)
      campus.style.cssText = `position:static;translate:none;display:block;width:560px;height:auto;--ground:${paper}`
      document.body.replaceChildren(campus)
      document.body.style.cssText = 'width:560px;height:auto;background:none'
    },
    [theme, paper[theme]]
  )
  await street
    .locator('svg')
    .screenshot({ path: `public/previews/street-${theme}.png`, omitBackground: true })
}
await browser.close()
