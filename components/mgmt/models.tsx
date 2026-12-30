'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { readModelList, saveModel } from '@/app/actions/mgmt'
import { field, primary, row, Sheet } from '@/components/settings/controls'
import { Busy } from '@/components/ui/pending'
import type { LanguageRole, ModelConfig, ModelProvider } from '@/lib/model-registry'
import { Block, card, Choice } from './parts'

const roles: readonly (readonly [string, readonly (readonly [LanguageRole, string])[]])[] = [
  [
    'answers',
    [
      ['chat', 'chat'],
      ['thinkHarder', 'think harder'],
      ['guestChat', 'chat without an account'],
    ],
  ],
  ['study hub', [['hubWriter', 'pages and letters']]],
  [
    'small jobs',
    [
      ['chatTitle', 'chat titles'],
      ['chatAutocomplete', 'finishing what you type'],
      ['followUps', 'suggested questions'],
      ['placementFormatter', 'placement results'],
      ['hubVtop', 'VTOP results'],
    ],
  ],
]

const efforts = {
  openai: [
    ['none', 'none'],
    ['low', 'low'],
    ['medium', 'medium'],
    ['high', 'high'],
  ],
  anthropic: [
    ['low', 'low'],
    ['medium', 'medium'],
    ['high', 'high'],
  ],
} as const

const same = (a: ModelConfig, b: ModelConfig) =>
  a.provider === b.provider && a.modelId === b.modelId && a.effort === b.effort

function configOf(provider: ModelProvider, modelId: string, effort: string): ModelConfig {
  const known = efforts[provider].some(([name]) => name === effort) ? effort : 'low'
  return { provider, modelId, effort: known } as ModelConfig
}

function ModelSheet({
  role,
  label,
  current,
  usual,
  lists,
  close,
  saved,
}: {
  role: LanguageRole
  label: string
  current: ModelConfig
  usual: ModelConfig
  lists: Record<ModelProvider, string[]> | null
  close: () => void
  saved: (config: ModelConfig) => void
}) {
  const [draft, setDraft] = useState(current)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const choices = [
    ...new Set([
      draft.modelId,
      ...(current.provider === draft.provider ? [current.modelId] : []),
      ...(usual.provider === draft.provider ? [usual.modelId] : []),
      ...(lists?.[draft.provider] ?? []),
    ]),
  ].filter(Boolean)
  async function save() {
    setBusy(true)
    setProblem('')
    const result = await saveModel({ role, config: draft }).catch(() => null)
    setBusy(false)
    if (!result?.ok) return setProblem('could not save. try again.')
    if (!result.data.saved) return setProblem('that model did not answer. nothing changed.')
    saved(draft)
    toast(`${label} now uses ${draft.modelId}`)
    close()
  }
  return (
    <Sheet title={label} close={close}>
      {role !== 'guestChat' && (
        <Choice
          label="company"
          value={draft.provider}
          disabled={busy}
          options={[
            ['openai', 'OpenAI'],
            ['anthropic', 'Anthropic'],
          ]}
          onChange={provider =>
            setDraft(
              configOf(
                provider,
                provider === current.provider
                  ? current.modelId
                  : (lists?.[provider][0] ?? (provider === usual.provider ? usual.modelId : '')),
                draft.effort
              )
            )
          }
        />
      )}
      <label className="block">
        model
        <select
          className={field + ' mt-1 min-h-11 w-full'}
          value={draft.modelId}
          disabled={busy}
          onChange={event => setDraft(configOf(draft.provider, event.target.value, draft.effort))}
        >
          {choices.map(id => (
            <option key={id}>{id}</option>
          ))}
        </select>
      </label>
      <div>
        <p className="mb-1">thinking</p>
        <Choice
          label="thinking"
          value={draft.effort}
          disabled={busy}
          options={efforts[draft.provider]}
          onChange={effort => setDraft(configOf(draft.provider, draft.modelId, effort))}
        />
      </div>
      <p role="status" className="min-h-6 text-sm text-destructive">
        {problem}
      </p>
      <div className="flex items-center justify-end gap-3">
        {!same(draft, usual) && (
          <button className="min-h-11 px-3" disabled={busy} onClick={() => setDraft(usual)}>
            use the usual one
          </button>
        )}
        <button
          className={primary}
          disabled={busy || !draft.modelId || same(draft, current)}
          onClick={() => void save()}
        >
          <Busy on={busy}>test and save</Busy>
        </button>
      </div>
    </Sheet>
  )
}

export function Models({
  models: initial,
  usual,
}: {
  models: Record<LanguageRole, ModelConfig>
  usual: Record<LanguageRole, ModelConfig>
}) {
  const [models, setModels] = useState(initial)
  const [open, setOpen] = useState<readonly [LanguageRole, string]>()
  const [lists, setLists] = useState<Record<ModelProvider, string[]> | null>(null)
  const router = useRouter()
  useEffect(() => {
    void readModelList()
      .then(result => result.ok && setLists(result.data))
      .catch(() => {})
  }, [])
  return (
    <>
      {roles.map(([title, jobs]) => (
        <Block key={title} title={title}>
          <div className={card}>
            {jobs.map(job => {
              const [role, label] = job
              const { modelId, effort } = models[role]
              return (
                <button
                  key={role}
                  className={row + ' justify-between transition-colors hover:text-primary'}
                  onClick={() => setOpen(job)}
                >
                  {label}
                  <span className="min-w-0 text-right font-normal text-muted-foreground">
                    {modelId}
                    {effort !== 'none' && <span className="block text-sm">thinks: {effort}</span>}
                  </span>
                </button>
              )
            })}
          </div>
        </Block>
      ))}
      {open && (
        <ModelSheet
          role={open[0]}
          label={open[1]}
          current={models[open[0]]}
          usual={usual[open[0]]}
          lists={lists}
          close={() => setOpen(undefined)}
          saved={config => {
            setModels({ ...models, [open[0]]: config })
            router.refresh()
          }}
        />
      )}
    </>
  )
}
