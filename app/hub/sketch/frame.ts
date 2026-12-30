// Generated code gets a real page of its own. The sandbox gives it an opaque origin, its policy
// blocks every request, and the parent's frame-src stops it from navigating elsewhere.
export const frame = `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{font:1rem/1.5 system-ui,sans-serif;color:var(--fg);accent-color:var(--accent);overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
main{display:flow-root;padding:4px}
button,input,select,textarea{font:inherit;max-width:100%;color:inherit;min-height:44px}
button,input:not([type=range]),select,textarea{padding:.45em .85em;border:1px solid var(--line);border-radius:10px;background:var(--card)}
button{cursor:pointer}
button:hover{color:var(--accent)}
button[aria-pressed=true],button[aria-selected=true]{border-color:var(--accent);color:var(--accent)}
button:disabled{opacity:.55;cursor:default}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
table{width:100%;border-collapse:collapse;text-align:left}
th,td{padding:.5em;border-bottom:1px solid var(--line)}
pre{overflow:auto}
</style></head><body><main></main>
<script>
const facts = {}
const say = message => parent.postMessage(message, '*')
// WebRTC is the one way out that the policy does not cover.
delete window.RTCPeerConnection
delete window.webkitRTCPeerConnection
let launched = false
let broken = false
addEventListener('error', () => { broken = true })
addEventListener('message', event => {
  if (event.source !== parent || !event.data?.theme) return
  const { html, theme } = event.data
  const page = document.documentElement
  page.style.colorScheme = theme.scheme
  page.style.fontSize = theme.size
  for (const key of ['fg', 'dim', 'line', 'card', 'accent', 'bad', 'good'])
    page.style.setProperty('--' + key, theme[key])
  Object.assign(facts, event.data.facts)
  if (launched) return
  launched = true
  const root = document.querySelector('main')
  // Scripts in a contextual fragment run in order as they are inserted.
  root.append(document.createRange().createContextualFragment(html))
  if (broken) return say('failed')
  say('ready')
  new ResizeObserver(() => say(Math.ceil(root.getBoundingClientRect().height))).observe(root)
})
</script></body></html>`
