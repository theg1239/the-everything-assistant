import type { ReactNode } from 'react'
import type { readOverview } from '@/lib/mgmt/overview'
import { Block, card, dayName, Fact, full, short } from './parts'
import { ReplyChart } from './reply-chart'

function Figure({ value, name, note }: { value: string; name: string; note?: string }) {
  return (
    <div>
      <p className="text-[clamp(2rem,6vw,2.75rem)] font-light leading-none tracking-[-.04em]">
        {value}
      </p>
      <p className="mt-2 text-[.9375rem]">{name}</p>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
    </div>
  )
}

export function Overview({
  data: { history, today, totals, models, night },
  paused,
  children,
}: {
  data: Awaited<ReturnType<typeof readOverview>>
  paused: number
  children: ReactNode
}) {
  const tokens = history.reduce((sum, day) => sum + day.tokens, 0)
  return (
    <>
      <div className="mb-10 grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-4">
        <Figure
          value={full(totals.people)}
          name="people"
          note={totals.joined ? `${full(totals.joined)} new this week` : 'none new this week'}
        />
        <Figure value={full(today.people)} name="here today" />
        <Figure
          value={full(today.replies + today.guests)}
          name="replies today"
          note={today.guests ? `${full(today.guests)} to guests` : undefined}
        />
        <Figure value={short(tokens)} name="tokens" note="last 30 days" />
      </div>
      <Block title="replies a day">
        <ReplyChart days={history} />
      </Block>
      <div className="grid gap-x-8 md:grid-cols-2">
        <Block title="right now">
          <dl className={card}>
            {children}
            <Fact name="VTOP linked">{full(totals.linked)}</Fact>
            <Fact name="VTOP stopped">{full(totals.unlinked)}</Fact>
            <Fact name="paused people">{full(paused)}</Fact>
          </dl>
        </Block>
        <div>
          <Block title="overnight" note={night ? dayName(night.day) : undefined}>
            <dl className={card}>
              {night ? (
                <>
                  <Fact name="written">{full(night.written)}</Fact>
                  <Fact name="letters sent">{full(night.letters)}</Fact>
                  <Fact name="failed">{full(night.failed)}</Fact>
                  {night.running > 0 && <Fact name="still writing">{full(night.running)}</Fact>}
                </>
              ) : (
                <p className="py-3 text-muted-foreground">nothing written yet</p>
              )}
            </dl>
          </Block>
          <Block title="models" note="tokens, last 30 days">
            <dl className={card}>
              {models.map(({ model, tokens }) => (
                <Fact key={model} name={model}>
                  {short(tokens)}
                </Fact>
              ))}
              {!models.length && <p className="py-3 text-muted-foreground">nothing used yet</p>}
            </dl>
          </Block>
        </div>
      </div>
    </>
  )
}
