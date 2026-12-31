import { cjk } from '@streamdown/cjk'
import type {
  CodeHighlighterPlugin,
  DiagramPlugin,
  HighlightOptions,
  HighlightResult,
  PluginConfig,
} from 'streamdown'

type CodeModule = typeof import('@streamdown/code')

const CODE_THEMES: ReturnType<CodeHighlighterPlugin['getThemes']> = ['github-light', 'github-dark']

let codePlugin: CodeHighlighterPlugin | null = null
let codePluginPromise: Promise<CodeHighlighterPlugin> | null = null

const loadCodePlugin = (): Promise<CodeHighlighterPlugin> => {
  codePluginPromise ??= import('@streamdown/code').then((mod: CodeModule) => {
    const plugin: CodeHighlighterPlugin = mod.code
    codePlugin = plugin
    return plugin
  })
  return codePluginPromise
}

const lazyCodePlugin: CodeHighlighterPlugin = {
  name: 'shiki',
  type: 'code-highlighter',
  getThemes: () => CODE_THEMES,
  getSupportedLanguages: () => codePlugin?.getSupportedLanguages() ?? [],
  supportsLanguage: language => codePlugin?.supportsLanguage(language) ?? true,
  highlight(options: HighlightOptions, callback?: (result: HighlightResult) => void) {
    if (codePlugin) return codePlugin.highlight(options, callback)
    if (typeof window === 'undefined') return null
    loadCodePlugin()
      .then(plugin => {
        const result = plugin.highlight(options, callback)
        if (result) callback?.(result)
      })
      .catch((error: unknown) => {
        console.error('[Streamdown Code] Failed to load highlighter:', error)
      })
    return null
  },
}

type MermaidConfig = Parameters<DiagramPlugin['getMermaid']>[0]
type MermaidInstance = ReturnType<DiagramPlugin['getMermaid']>

let mermaidPluginPromise: Promise<DiagramPlugin> | null = null

const loadMermaidPlugin = (): Promise<DiagramPlugin> => {
  mermaidPluginPromise ??= import('@streamdown/mermaid').then(mod => {
    const plugin: DiagramPlugin = mod.createMermaidPlugin({
      config: {
        layout: 'dagre',
        look: 'classic',
        flowchart: { minNodeWidth: 0, wrappingWidth: 200 },
        state: { minNodeWidth: 0, wrappingWidth: 200 },
      },
    })
    return plugin
  })
  return mermaidPluginPromise
}

const createLazyMermaidInstance = (initialConfig: MermaidConfig): MermaidInstance => {
  let config = initialConfig
  return {
    initialize(nextConfig) {
      config = nextConfig
    },
    async render(id, source) {
      const plugin = await loadMermaidPlugin()
      return plugin.getMermaid(config).render(id, source)
    },
  }
}

const lazyMermaidPlugin: DiagramPlugin = {
  name: 'mermaid',
  type: 'diagram',
  language: 'mermaid',
  getMermaid: config => createLazyMermaidInstance(config),
}

export const streamdownPlugins: PluginConfig = {
  code: lazyCodePlugin,
  mermaid: lazyMermaidPlugin,
  cjk,
}

const diagram = (darkMode: boolean, box: string, edge: string, line: string, text: string) => {
  const fontFamily = 'var(--font-sans), system-ui, sans-serif'
  return {
    config: {
      theme: 'base' as const,
      fontFamily,
      themeVariables: {
        darkMode,
        fontFamily,
        fontSize: '15px',
        background: 'transparent',
        primaryColor: box,
        primaryBorderColor: edge,
        primaryTextColor: text,
        lineColor: line,
        textColor: text,
        edgeLabelBackground: box,
        clusterBkg: 'transparent',
        clusterBorder: edge,
        noteBkgColor: box,
        noteBorderColor: edge,
        noteTextColor: text,
      },
    },
  }
}
export const diagramThemes = {
  light: diagram(false, '#e1dff0', '#8d7fc4', '#494c5e', '#101223'),
  dark: diagram(true, '#252d49', '#6f69a8', '#b8c0d6', '#f3f5fe'),
}

export const contentMayContainMath = (content: string): boolean =>
  content.includes('$') || /(?:`{3,}|~{3,})[ \t]*math\b/i.test(content)

let pluginsWithMath: PluginConfig | null = null
let pluginsWithMathPromise: Promise<PluginConfig> | null = null
const mathListeners = new Set<() => void>()

export const loadStreamdownPluginsWithMath = (): Promise<PluginConfig> => {
  pluginsWithMathPromise ??= import('@streamdown/math')
    .then(({ createMathPlugin }) => {
      const plugins: PluginConfig = {
        ...streamdownPlugins,
        math: createMathPlugin({ singleDollarTextMath: true }),
      }
      pluginsWithMath = plugins
      return plugins
    })
    .catch((error: unknown) => {
      console.error('[Streamdown Math] Failed to load math plugin:', error)
      pluginsWithMath = streamdownPlugins
      return streamdownPlugins
    })
    .finally(() => {
      mathListeners.forEach(listener => listener())
    })
  return pluginsWithMathPromise
}

export const getStreamdownPluginsWithMath = (): PluginConfig | null => pluginsWithMath

export const subscribeStreamdownPluginsWithMath = (listener: () => void): (() => void) => {
  mathListeners.add(listener)
  return () => {
    mathListeners.delete(listener)
  }
}
