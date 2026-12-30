import { useState } from 'react'
import { useTheme } from 'next-themes'
import { toast } from 'sonner'
import { usePreferenceEditor } from '@/hooks/use-preferences'
import { useMiniPlayerStore } from '@/lib/stores/useMiniPlayerStore'
import { sendBriefing } from '@/app/actions/briefing'
import { field, row, Toggle } from './controls'

const styles = {
  aurora: 'aurora',
  beams: 'light beams',
  dither: 'dither',
  'floating-lines': 'floating lines',
  terminal: 'faulty terminal',
  grid: 'reactive grid',
  'color-bands': 'color bands',
  gradient: 'gradient',
  solid: 'lights out',
}

export default function Preferences() {
  const { theme, setTheme } = useTheme()
  const { preferences, save, disabled, error } = usePreferenceEditor()
  const player = useMiniPlayerStore(state => state.enabled)
  const [sending, setSending] = useState(false)
  const bg = preferences?.backgroundConfig
  const daily = preferences?.dailyBriefing
  async function send() {
    setSending(true)
    try {
      const result = await sendBriefing({})
      if (result.ok) toast.success('briefing sent')
      else
        toast.error(result.code === 'limited' ? 'try again in an hour' : 'could not send briefing')
    } catch {
      toast.error('could not send briefing')
    } finally {
      setSending(false)
    }
  }
  function time(label: string, key: 'dismissTime' | 'emailTime') {
    return (
      <label className={row + ' flex-wrap justify-between'}>
        {label}
        <input
          type="time"
          className={field + ' sm:text-sm'}
          disabled={disabled}
          value={daily?.[key] ?? '07:30'}
          onChange={e => {
            if (e.target.value) save({ dailyBriefing: { [key]: e.target.value } })
          }}
        />
      </label>
    )
  }
  return (
    <div className="space-y-8 [&_h3]:mb-1.5 [&_h3]:text-sm [&_h3]:font-medium [&_h3]:text-muted-foreground">
      <section>
        <h3>theme</h3>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(5.75rem,100%),1fr))] rounded-[14px] bg-well p-[3px] shadow-press dark:md:bg-background">
          {['light', 'dark', 'system'].map(value => (
            <button
              key={value}
              aria-pressed={theme === value}
              className="min-h-[44px] rounded-[11px] text-[.9375rem] font-medium aria-pressed:bg-popover aria-pressed:text-primary dark:aria-pressed:bg-card"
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
        <p role="status">loading preferences…</p>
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
              <Toggle
                label="mini player"
                checked={player}
                onChange={useMiniPlayerStore.getState().setEnabled}
              />
              <Toggle
                label="background"
                disabled={disabled}
                checked={bg?.enabled ?? false}
                onChange={enabled => save({ backgroundConfig: { enabled } })}
              />
              {bg?.enabled && (
                <label className={row + ' flex-wrap justify-between'}>
                  background style
                  <select
                    className={field}
                    disabled={disabled}
                    value={bg.type ?? 'aurora'}
                    onChange={e => save({ backgroundConfig: { type: e.target.value } })}
                  >
                    {Object.entries(styles).map(([value, name]) => (
                      <option key={value} value={value}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </section>
          <section>
            <h3>daily briefing</h3>
            <div className="divide-y divide-border">
              {time('close briefing at', 'dismissTime')}
              <Toggle
                label="email summary"
                disabled={disabled}
                checked={daily?.emailEnabled ?? false}
                onChange={emailEnabled => save({ dailyBriefing: { emailEnabled } })}
              />
              {daily?.emailEnabled && (
                <>
                  {time('send email at (IST)', 'emailTime')}
                  <button
                    className="min-h-[44px] w-full text-left font-medium text-primary"
                    onClick={send}
                    disabled={sending || disabled}
                  >
                    {sending ? 'sending…' : 'send test briefing'}
                  </button>
                </>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  )
}
