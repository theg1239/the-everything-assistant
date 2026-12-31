'use client'

import Link from 'next/link'
import { useTheme } from 'next-themes'
import { FileLink } from './file-link'
import { imageUrl, pagePath, webUrl } from '@/lib/output-url'
import 'katex/dist/katex.min.css'
import { memo, Suspense, use, useEffect, useSyncExternalStore } from 'react'
import { normalizeMath } from '@/lib/markdown-math'
import { mendTables } from '@/lib/markdown-table'
import { Streamdown } from 'streamdown'
import {
  contentMayContainMath,
  diagramThemes,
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
  const theme = useTheme().resolvedTheme === 'light' ? 'light' : 'dark'
  const markdown = mendTables(normalizeMath(content))
  const needsMath = contentMayContainMath(markdown)
  const loadedPluginsWithMath = useSyncExternalStore(
    subscribeStreamdownPluginsWithMath,
    getStreamdownPluginsWithMath,
    getStreamdownPluginsWithMath
  )
  const isHydrated = useSyncExternalStore(subscribeNoop, getClientSnapshot, getServerSnapshot)

  let plugins = streamdownPlugins
  if (needsMath) {
    if (loadedPluginsWithMath) {
      plugins = loadedPluginsWithMath
    } else if (!isHydrated) {
      plugins = use(loadStreamdownPluginsWithMath())
    }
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
      mermaid={diagramThemes[theme]}
      lineNumbers={false}
      codeBlockMaxHeight={0}
      urlTransform={(url, key) =>
        key === 'href' ? (webUrl(url) ?? pagePath(url)) : key === 'src' ? imageUrl(url) : undefined
      }
      components={{
        a: ({ children, href }) =>
          pagePath(href) ? (
            <Link href={pagePath(href)!} prefetch={false} data-streamdown="link">
              {children}
            </Link>
          ) : href ? (
            <FileLink
              href={href}
              title={typeof children === 'string' ? children : undefined}
              data-streamdown="link"
            >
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
