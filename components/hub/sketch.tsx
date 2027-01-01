'use client'

import { useEffect, useRef, useState } from 'react'
import type { Block } from '@/lib/answers/parse'
import type { Facts } from '@/lib/pages/page'

const failed = new Set<string>()
let font: Promise<ArrayBuffer | undefined> | undefined

async function readFont() {
  const link = document.querySelector<HTMLLinkElement>('link[rel=preload][as=font]')
  if (!link) return
  const response = await fetch(link.href, { signal: AbortSignal.timeout(1000) })
  return response.ok ? response.arrayBuffer() : undefined
}

function theme() {
  const style = getComputedStyle(document.documentElement)
  const color = (name: string) => 'hsl(' + style.getPropertyValue('--' + name) + ')'
  return {
    scheme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
    size: style.fontSize,
    fg: color('foreground'),
    dim: color('muted-foreground'),
    line: color('border'),
    card: color(document.documentElement.classList.contains('dark') ? 'card' : 'popover'),
    accent: color('primary'),
    on: color('primary-foreground'),
    soft: color(document.documentElement.classList.contains('dark') ? 'border' : 'secondary'),
    bad: color('destructive'),
    good: color('primary'),
  }
}

export default function Sketch({
  block,
  facts,
}: {
  block: Extract<Block, { kind: 'sketch' }>
  facts: Facts
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [height, resize] = useState(block.height)
  const [enabled, enable] = useState(false)
  const [broken, fail] = useState(false)
  const [loaded, load] = useState(false)
  useEffect(() => {
    let active = true
    let timer: number
    let key = ''
    function stop() {
      if (!active) return
      failed.add(key)
      fail(true)
    }
    function receive(event: MessageEvent) {
      if (!frame.current || event.source !== frame.current.contentWindow || event.origin !== 'null')
        return
      if (event.data === 'failed') stop()
      if (event.data === 'ready') {
        clearTimeout(timer)
        sessionStorage.removeItem(key)
      }
      if (typeof event.data === 'number' && Number.isFinite(event.data))
        resize(Math.min(1600, Math.max(44, event.data)))
    }
    window.addEventListener('message', receive)
    crypto.subtle
      .digest('SHA-256', new TextEncoder().encode(block.html))
      .then(hash => {
        if (!active) return
        key = 'failed-sketch:' + Array.from(new Uint8Array(hash)).join('.')
        if (failed.has(key) || sessionStorage.getItem(key)) return fail(true)
        sessionStorage.setItem(key, '1')
        timer = window.setTimeout(stop, 8000)
        enable(true)
      })
      .catch(stop)
    return () => {
      active = false
      clearTimeout(timer)
      if (key) sessionStorage.removeItem(key)
      window.removeEventListener('message', receive)
    }
  }, [block.html])
  useEffect(() => {
    if (!loaded || broken) return
    font ??= readFont().catch(() => undefined)
    async function send() {
      const bytes = await font
      frame.current?.contentWindow?.postMessage(
        {
          html: block.html,
          font: bytes,
          theme: theme(),
          facts: Object.fromEntries(Array.from(facts, ([name, fact]) => [name, fact.value])),
        },
        '*'
      )
    }
    void send()
    const observer = new MutationObserver(send)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'style'],
    })
    return () => observer.disconnect()
  }, [loaded, broken, block.html, facts])
  if (broken || !enabled)
    return (
      <p className="study-stage" style={broken ? undefined : { minHeight: height + 48 }}>
        {block.alt}
      </p>
    )
  return (
    <div className="study-stage">
      <iframe
        ref={frame}
        title={block.alt}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        src="/hub/sketch"
        className="block w-full border-0"
        height={height}
        onLoad={() => load(true)}
      />
    </div>
  )
}
