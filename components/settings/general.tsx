import { useFlags } from '@/contexts/flags-context'
import { Bones } from '@/components/ui/pending'
import { useEffect, useEffectEvent, useRef } from 'react'
import { useTheme } from 'next-themes'
import { usePreferenceEditor } from '@/hooks/use-preferences'
import { useMiniPlayerStore } from '@/lib/stores/useMiniPlayerStore'
import { field, row, Toggle } from './controls'

function Wish({
  saved,
  disabled,
  save,
}: {
  saved: string
  disabled: boolean
  save: (wish: string) => void
}) {
  const draft = useRef(saved)
  const sent = useRef(saved)
  const flush = () => {
    const wish = draft.current.trim()
    if (wish === sent.current) return
    sent.current = wish
    save(wish)
  }
  const close = useEffectEvent(flush)
  useEffect(() => () => close(), [])
  return (
    <label className="block py-3">
      what do you want from your hub?
      <textarea
        className={field + ' mt-2 block w-full'}
        rows={3}
        maxLength={1200}
        disabled={disabled}
        defaultValue={saved}
        onChange={e => {
          draft.current = e.target.value
        }}
        onBlur={flush}
      />
    </label>
  )
}

export default function Preferences({ linked }: { linked?: boolean }) {
  const { theme, setTheme } = useTheme()
  const { preferences, save, disabled, error } = usePreferenceEditor()
  const { music } = useFlags()
  const player = useMiniPlayerStore(state => state.enabled)
  const daily = preferences?.dailyBriefing
  return (
    <div className="space-y-8 [&_h3]:mb-1.5 [&_h3]:text-sm [&_h3]:font-medium [&_h3]:text-muted-foreground">
      <section>
        <h3>theme</h3>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(5.75rem,100%),1fr))] rounded-[14px] bg-well p-[3px] shadow-press dark:md:bg-background">
          {['light', 'dark', 'system'].map(value => (
            <button
              key={value}
              aria-pressed={theme === value}
              className="min-h-[2.75rem] rounded-[11px] text-[.9375rem] font-medium aria-pressed:bg-popover aria-pressed:text-primary dark:aria-pressed:bg-card"
              onClick={() => setTheme(value)}
            >
              {value}
            </button>
          ))}
        </div>
      </section>
      {error ? (
        <p role="alert">could not load preferences</p>
      ) : !preferences ? (
        <Bones of="preferences" widths={[30, 62, 54, 58]} className="gap-8 py-4" />
      ) : (
        <>
          <section>
            <h3>chat</h3>
            <div className="divide-y divide-border">
              <Toggle
                label="follow-up suggestions"
                disabled={disabled}
                checked={preferences.followUpSuggestions ?? true}
                onChange={followUpSuggestions => save({ followUpSuggestions })}
              />
              {music && (
                <Toggle
                  label="music"
                  checked={player}
                  onChange={useMiniPlayerStore.getState().setEnabled}
                />
              )}
            </div>
          </section>
          <section>
            <h3>study hub</h3>
            <div className="divide-y divide-border">
              <Toggle
                label="write my page overnight"
                note={
                  linked === false ? 'needs VTOP linked' : 'uses your records, chats and memories'
                }
                disabled={disabled}
                checked={daily?.overnight ?? false}
                onChange={overnight =>
                  save({ dailyBriefing: { overnight, ...(!overnight && { emailEnabled: false }) } })
                }
              />
              {daily?.overnight && (
                <>
                  <Toggle
                    label="email me when it’s worth it"
                    disabled={disabled}
                    checked={daily.emailEnabled ?? false}
                    onChange={emailEnabled => save({ dailyBriefing: { emailEnabled } })}
                  />
                  <label className={row + ' flex-wrap justify-between'}>
                    {daily.emailEnabled ? 'send email at (ist)' : 'page ready by (ist)'}
                    <input
                      type="time"
                      className={field + ' sm:text-sm'}
                      disabled={disabled}
                      value={daily.emailTime ?? '07:30'}
                      onChange={e => {
                        if (e.target.value) save({ dailyBriefing: { emailTime: e.target.value } })
                      }}
                    />
                  </label>
                </>
              )}
              <Wish
                saved={daily?.wish ?? ''}
                disabled={disabled}
                save={wish => save({ dailyBriefing: { wish } })}
              />
            </div>
          </section>
        </>
      )}
    </div>
  )
}
