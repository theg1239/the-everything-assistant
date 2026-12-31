'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { dropTip, keepTip } from '@/app/actions/tips'
import { primary } from '@/components/settings/controls'
import { Busy } from '@/components/ui/pending'
import { Block, card, dayName } from './parts'

type Waiting = { id: string; claim: string; correction: string | null; createdAt: string }

export function Tips({ first }: { first: Waiting[] }) {
  const [tips, setTips] = useState(first)
  const [added, setAdded] = useState<string[]>([])
  const [busy, setBusy] = useState<string>()
  async function decide(id: string, keep: boolean) {
    setBusy(id)
    const result = await (keep ? keepTip(id) : dropTip(id)).catch(() => null)
    setBusy(undefined)
    if (!result?.ok) return void toast.error('could not save. try again.')
    setTips(tips => tips.filter(tip => tip.id !== id))
    const { data } = result
    if (data?.length) setAdded(added => [...data, ...added])
    else if (data) toast('nothing in it worth passing on')
  }
  return (
    <>
      <Block title="waiting for you" note="what students say has changed, or is still true">
        {tips.length ? (
          <div className="space-y-3">
            {tips.map(({ id, claim, correction, createdAt }) => (
              <div key={id} className={card + ' !py-4 [overflow-wrap:anywhere]'}>
                <p className="text-sm text-muted-foreground">{claim}</p>
                <p className="mt-1">{correction ?? 'still true'}</p>
                <div className="mt-2 flex items-center gap-2">
                  <span className="mr-auto text-sm text-muted-foreground">
                    {dayName(createdAt)}
                  </span>
                  <button
                    className="min-h-11 px-3 disabled:opacity-50"
                    disabled={!!busy}
                    onClick={() => void decide(id, false)}
                  >
                    drop
                  </button>
                  <button
                    className={primary}
                    disabled={!!busy}
                    onClick={() => void decide(id, true)}
                  >
                    <Busy on={busy === id}>pass on</Busy>
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground">nothing waiting</p>
        )}
      </Block>
      {added.length > 0 && (
        <Block title="the assistant now knows">
          <ul className={card + ' space-y-3 !py-4'}>
            {added.map(claim => (
              <li key={claim}>{claim}</li>
            ))}
          </ul>
        </Block>
      )}
    </>
  )
}
