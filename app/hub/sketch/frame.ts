// The frame owns the DOM. Only the isolated worker receives executable source.
const runtime = String.raw`
const nodes = new Map()
const facts = Object.create(null)
let launch
function query(scope) {
  const all=selector=>[...nodes.values()].filter(node=>{
    if(scope!==null && !node.parents.includes(scope))return false
    if(selector.startsWith('#'))return node.id===selector.slice(1)
    if(selector.startsWith('.'))return node.classes.includes(selector.slice(1))
    return node.tagName.toLowerCase()===selector.toLowerCase()
  })
  return {querySelectorAll:all,querySelector:selector=>all(selector)[0]??null}
}
function element({key,id,classes,parents,textContent,value,checked,disabled,tagName}) {
  const node = {id,tagName,classes,parents,...query(key),focus:()=>postMessage({key,op:'focus'})}
  const listeners = new Map()
  node.addEventListener = (type, fn) => listeners.set(type,fn)
  node.fire = type => {
    const event = {target:node,currentTarget:node,type,preventDefault(){}}
    node['on'+type]?.(event)
    listeners.get(type)?.call(node,event)
  }
  for(const [op,v] of Object.entries({textContent,value,checked,disabled,innerHTML:""})) {
    let current = v
    Object.defineProperty(node,op,{
      get:()=>current,
      set:x=>{current=x;postMessage({key,op,value:x})}
    })
  }
  Object.defineProperty(node,'valueAsNumber',{get:()=>Number(node.value)})
  nodes.set(key,node)
}
const document = {
  ...query(null),
  getElementById:id=>[...nodes.values()].find(n=>n.id===id)??null
}
onunhandledrejection=()=>postMessage({op:'error'})
onmessage=({data})=>{
  if(data.facts)Object.assign(facts,data.facts)
  if(data.nodes){
    data.nodes.forEach(element)
    launch()
  }else if(data.key!==undefined){
    const node=nodes.get(data.key)
    if(data.value!==undefined)node.value=data.value
    if(data.checked!==undefined)node.checked=data.checked
    node.fire(data.type)
  }
  postMessage({op:'ready'})
}
launch=()=>{
"use strict"
`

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
button:disabled{opacity:.55;cursor:default}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
table{width:100%;border-collapse:collapse;text-align:left}
th,td{padding:.5em;border-bottom:1px solid var(--line)}
pre{overflow:auto}
</style></head><body><main></main>
<script>
const root=document.querySelector('main')
const send=message=>parent.postMessage(message,'*')
let worker, timer, pending=false
function stop(){
  clearTimeout(timer)
  worker?.terminate()
  send('failed')
}
function request(data){
  if(!worker)return
  if(!pending)timer=setTimeout(stop,1200)
  pending=true
  worker.postMessage(data)
}
function clean(html,scripts=[]){
  const t=document.createElement('template')
  t.innerHTML=html
  const allowed=/^(div|span|p|b|strong|i|em|small|sup|sub|label|input|select|option|textarea|button|output|h[1-6]|section|article|ul|ol|li|dl|dt|dd|pre|code|br|hr|table|thead|tbody|tfoot|tr|th|td|caption|details|summary|style|progress|meter|fieldset|legend|figure|figcaption|svg|g|line|rect|path|circle|ellipse|polygon|polyline|text|tspan)$/
  const attrs=/^(id|class|style|type|title|role|scope|aria-[a-z-]+|for|placeholder|value|min|max|step|disabled|checked|selected|name|tabindex|colspan|rowspan|viewBox|width|height|x|y|x1|x2|y1|y2|d|r|rx|ry|cx|cy|stroke|stroke-width|fill|points|transform|text-anchor)$/
  for(const el of t.content.querySelectorAll('*')){
    if(el.localName==='script')scripts.push(el.textContent)
    if(!allowed.test(el.localName)){el.remove();continue}
    for(const attr of [...el.attributes])if(!attrs.test(attr.name))el.removeAttributeNode(attr)
    if(el.localName==='input' && !/^(text|number|radio|checkbox|range|date)$/.test(el.type))el.type='text'
  }
  return t.content
}
function start(html){
  const scripts=[]
  root.append(clean(html,scripts))
  new ResizeObserver(()=>send(Math.ceil(root.getBoundingClientRect().height))).observe(root)
  if(!scripts.length){send('ready');return}
  const elements=[...root.querySelectorAll('*:not(style)')]
  const keys=new Map(elements.map((el,i)=>[el,i]))
  const source=${JSON.stringify(runtime)}+scripts.join('\\n')+'\\n}'
  const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}))
  worker=new Worker(url)
  URL.revokeObjectURL(url)
  worker.onerror=stop
  worker.onmessageerror=stop
  worker.onmessage=({data})=>{
    if(!data)return stop()
    const {key,op,value}=data
    if(op==='ready'){
      pending=false
      clearTimeout(timer)
      send('ready')
      return
    }
    const el=Number.isInteger(key)&&elements[key]
    if(!el)return stop()
    if(op==='focus')el.focus()
    else if(op==='innerHTML'&&typeof value==='string'&&value.length<=64000)el.replaceChildren(clean(value))
    else if((op==='textContent'||op==='value') && (typeof value==='string'||typeof value==='number'))el[op]=value
    else if(op==='checked'||op==='disabled')el[op]=!!value
    else stop()
  }
  for(const type of ['click','input','change']){
    root.addEventListener(type,e=>{
      let el=e.target
      while(el&&!keys.has(el))el=el.parentElement
      if(el)request({type,key:keys.get(el),value:el.value,checked:el.checked})
    })
  }
  return elements.map((el,key)=>{
    const {id,textContent,tagName,value,checked,disabled}=el
    const parents=[]
    for(let p=el.parentElement;p&&p!==root;p=p.parentElement)parents.push(keys.get(p))
    return {key,id,classes:[...el.classList],parents,textContent,tagName,value,checked,disabled}
  })
}
let started=false
addEventListener('message',e=>{
  if(e.source!==parent||!e.data?.theme)return
  const {html,theme,facts}=e.data
  document.documentElement.style.colorScheme=theme.scheme
  document.documentElement.style.fontSize=theme.size
  for(const key of ['fg','dim','line','card','accent','bad','good'])root.style.setProperty('--'+key,theme[key])
  document.body.style.color=theme.fg
  try{
    const nodes=started?undefined:start(html)
    started=true
    request({nodes,facts})
  }catch{stop()}
})
setInterval(()=>{if(!pending)request({})},1000)
</script></body></html>`
