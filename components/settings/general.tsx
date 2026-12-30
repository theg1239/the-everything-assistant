import { useTheme } from 'next-themes'
import { usePreferenceEditor } from '@/hooks/use-preferences'
import { useMiniPlayerStore } from '@/lib/stores/useMiniPlayerStore'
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
  const bg = preferences?.backgroundConfig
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
            <h3>study hub</h3>
            <div className="divide-y divide-border">
              <Toggle
                label="write my page overnight"
                note="uses your chats, memories and vtop records"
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
              <label className="block py-3">
                what do you want from your hub?
                <textarea
                  key={daily?.wish}
                  className={field + ' mt-2 block w-full'}
                  rows={3}
                  maxLength={1200}
                  disabled={disabled}
                  defaultValue={daily?.wish ?? ''}
                  onBlur={e => {
                    const wish = e.target.value.trim()
                    if (wish !== (daily?.wish ?? '')) save({ dailyBriefing: { wish } })
                  }}
                />
              </label>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
