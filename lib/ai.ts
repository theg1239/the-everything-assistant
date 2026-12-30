import { wrapLanguageModel, type LanguageModelMiddleware } from 'ai'
import { auth } from './auth'
import { modelUploadUrl, uploadPath } from './upload-access'
import { readSettings } from './settings'
import { WORD } from './word-type'
import { wordParts } from './word-upload'
import { createAnthropic } from '@ai-sdk/anthropic'
import { createOpenAI } from '@ai-sdk/openai'
import { DECISION_MODEL, type LanguageRole, type ModelConfig } from './model-registry'

export const openai = createOpenAI()
const anthropic = createAnthropic()

const isUploadUrl = (part: { data: { type: string; url?: URL } }) =>
  part.data.type === 'url' && part.data.url?.pathname === uploadPath

function readUploads(): LanguageModelMiddleware {
  const words = new Map<string, ReturnType<typeof wordParts>>()
  return {
    overrideSupportedUrls: async ({ model }) => ({
      ...(await model.supportedUrls),
      [WORD]: [/\/api\/files\/upload\?/],
    }),
    async transformParams({ params }) {
      const theirs = params.prompt.some(
        ({ role, content }) =>
          role === 'user' && content.some(part => part.type === 'file' && isUploadUrl(part))
      )
      if (!theirs) return params
      const userId = (await auth())?.user.id
      if (!userId) throw new Error('Sign in to attach files')
      const read = (url: URL) => {
        const known = words.get(url.href) ?? wordParts(url, userId)
        words.set(url.href, known)
        return known
      }
      const prompt = await Promise.all(
        params.prompt.map(async message => {
          if (message.role !== 'user') return message
          const content = await Promise.all(
            message.content.map(async part => {
              if (part.type !== 'file' || part.data.type !== 'url' || !isUploadUrl(part))
                return part
              if (part.mediaType === WORD) return read(part.data.url)
              return {
                ...part,
                data: { type: 'url' as const, url: modelUploadUrl(part.data.url, userId) },
              }
            })
          )
          return { ...message, content: content.flat() }
        })
      )
      return { ...params, prompt }
    },
  }
}

export const modelFrom = ({ provider, modelId }: ModelConfig) => {
  const model = provider === 'anthropic' ? anthropic(modelId) : openai(modelId)
  return wrapLanguageModel({ model, middleware: readUploads() })
}
export const languageModel = async (role: LanguageRole) =>
  modelFrom((await readSettings()).models[role])
export const decisionModel = () => openai.decisionModel(DECISION_MODEL)

type Options = {
  openai?: { store: false; reasoningEffort: ModelConfig['effort']; promptCacheKey: string }
  anthropic?: {
    effort: Exclude<ModelConfig['effort'], 'none'>
    cacheControl: { type: 'ephemeral' }
    fallbacks: 'default'
  }
}

export async function providerOptions(
  role: LanguageRole,
  wanted?: ModelConfig['effort']
): Promise<Options> {
  return optionsFor((await readSettings()).models[role], role, wanted)
}

export function optionsFor(
  config: ModelConfig,
  role: LanguageRole,
  effort: ModelConfig['effort'] = config.effort
): Options {
  if (config.provider === 'anthropic')
    return {
      anthropic: {
        effort: effort === 'none' ? 'low' : effort,
        cacheControl: { type: 'ephemeral' },
        fallbacks: 'default',
      },
    }
  return {
    openai: { store: false, reasoningEffort: effort, promptCacheKey: `tea:${role}` },
  }
}
