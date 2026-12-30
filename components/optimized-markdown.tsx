'use client'

import { FileLink } from './file-link'
import { imageUrl, webUrl } from '@/lib/output-url'
import 'katex/dist/katex.min.css'
import { memo, Suspense, use, useEffect, useSyncExternalStore } from 'react'
import { normalizeMath } from '@/lib/markdown-math'
import { Streamdown } from 'streamdown'
import {
  contentMayContainMath,
  getStreamdownPluginsWithMath,
  loadStreamdownPluginsWithMath,
  streamdownPlugins,
  subscribeStreamdownPluginsWithMath,
} from '@/lib/streamdown-config'

type OptimizedMarkdownProps = {
  id: string
  content: string
  isAnimating?: boolean
}

const subscribeNoop = () => () => {}
const getClientSnapshot = () => true
const getServerSnapshot = () => false

function MarkdownBody({ id, content, isAnimating = false }: OptimizedMarkdownProps) {
  const markdown = normalizeMath(content)
  const needsMath = contentMayContainMath(markdown)
  const loadedPluginsWithMath = useSyncExternalStore(
    subscribeStreamdownPluginsWithMath,
    getStreamdownPluginsWithMath,
    getStreamdownPluginsWithMath
  )
  // False during SSR and hydration, true for every client render after that.
  const isHydrated = useSyncExternalStore(subscribeNoop, getClientSnapshot, getServerSnapshot)

  let plugins = streamdownPlugins
  if (needsMath) {
    if (loadedPluginsWithMath) {
      plugins = loadedPluginsWithMath
    } else if (!isHydrated) {
      // SSR / hydration: wait for the math plugin so server and client markup match.
      plugins = use(loadStreamdownPluginsWithMath())
    }
    // Client renders show the text without math until the plugin arrives, then re-render in place.
  }

  useEffect(() => {
    if (needsMath && !loadedPluginsWithMath) void loadStreamdownPluginsWithMath()
  }, [needsMath, loadedPluginsWithMath])

  return (
    <Streamdown
      key={id}
      className="streamdown-content"
      isAnimating={isAnimating}
      mode={isAnimating ? 'streaming' : 'static'}
      plugins={plugins}
      urlTransform={(url, key) =>
        key === 'href' ? webUrl(url) : key === 'src' ? imageUrl(url) : undefined
      }
      components={{
        a: ({ children, href }) =>
          href ? (
            <FileLink href={href} title={typeof children === 'string' ? children : undefined}>
              {children}
            </FileLink>
          ) : (
            <>{children}</>
          ),
        table: ({ children }) => (
          <div
            role="region"
            aria-label="table"
            tabIndex={0}
            className="max-w-full overflow-x-auto rounded-xl"
          >
            <table>{children}</table>
          </div>
        ),
      }}
      controls={{
        table: true,
        code: true,
      }}
    >
      {markdown}
    </Streamdown>
  )
}

export const OptimizedMarkdown = memo(
  function PureOptimizedMarkdown(props: OptimizedMarkdownProps) {
    return (
      <Suspense fallback={null}>
        <MarkdownBody {...props} />
      </Suspense>
    )
  },
  (prev, next) =>
    prev.content === next.content && prev.id === next.id && prev.isAnimating === next.isAnimating
)
