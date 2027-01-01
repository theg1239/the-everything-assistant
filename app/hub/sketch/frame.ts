export const frame = `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{font:1rem/1.6 site,system-ui,sans-serif;color:var(--fg);accent-color:var(--accent);overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
body{display:grid;grid-template-columns:minmax(0,1fr);min-height:100vh;align-content:center}
main{overflow-x:auto;padding:3px}
button,input,select,textarea{font:inherit;font-size:.9375rem;max-width:100%;color:inherit;min-height:44px}
button,select{border:0;border-radius:99px;padding:.5em 1.25em;background:var(--soft)}
input:not([type=range],[type=checkbox],[type=radio]),textarea{border:0;border-radius:12px;padding:.5em .9em;background:var(--soft)}
input[type=range]{width:100%;margin:0}
input:is([type=checkbox],[type=radio]){width:20px;min-height:20px}
button{cursor:pointer;transition:background .15s,color .15s}
button:is(.main,[aria-pressed=true],[aria-selected=true]){background:var(--accent);color:var(--on)}
button:disabled{opacity:.45;cursor:default}
:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
table{width:100%;border-collapse:collapse;text-align:left;overflow-wrap:break-word}
th,td{padding:.7em .5em .7em 0}
th{font-weight:400;font-size:.875rem;color:var(--dim)}
td{border-top:1px solid var(--line)}
strong,b{font-weight:500}
p{margin:0 0 .75em}
pre{overflow:auto}
</style></head><body><main></main>
<script>
const say = message => parent.postMessage(message, '*')
let missing = false
const facts = new Proxy({}, {
  get(known, name) {
    if (typeof name === 'string' && /^[a-z][a-z0-9_]*$/.test(name) && !(name in known)) {
      if (!missing) say({ missing: name })
      missing = true
    }
    return known[name]
  },
})
// WebRTC is the one way out that the policy does not cover.
delete window.RTCPeerConnection
delete window.webkitRTCPeerConnection
let launched = false
let broken = false
addEventListener('error', () => { broken = true })
addEventListener('message', async event => {
  if (event.source !== parent || !event.data?.theme) return
  const { html, theme, font } = event.data
  const page = document.documentElement
  page.style.colorScheme = theme.scheme
  page.style.fontSize = theme.size
  for (const key of ['fg', 'dim', 'line', 'card', 'soft', 'accent', 'on', 'bad', 'good'])
    page.style.setProperty('--' + key, theme[key])
  Object.assign(facts, event.data.facts)
  if (launched) return
  launched = true
  if (font) {
    const face = new FontFace('site', font, { weight: '100 900' })
    await face.load().then(() => document.fonts.add(face), () => {})
  }
  const root = document.querySelector('main')
  // Scripts in a contextual fragment run in order as they are inserted.
  root.append(document.createRange().createContextualFragment(html))
  if (missing) return
  if (broken) return say('failed')
  say('ready')
  const measure = () => say(Math.ceil(root.getBoundingClientRect().height))
  measure()
  new ResizeObserver(measure).observe(root)
})
</script></body></html>`
