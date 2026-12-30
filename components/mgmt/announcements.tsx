'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { deleteBroadcast, sendBroadcast, updateBroadcast } from '@/app/actions/broadcast'
import { BroadcastDialog } from '@/components/broadcast-dialog'
import { Pencil, Trash } from '@/components/icons'
import { Confirm, field, iconButton, primary, Sheet } from '@/components/settings/controls'
import { Busy } from '@/components/ui/pending'
import type { BroadcastSlide, LatestBroadcastResponse } from '@/types/api/broadcast'
import { Block, card, dayName } from './parts'

const blank: BroadcastSlide = { title: '', text: '', image: '' }

export function Announcements({ first }: { first: LatestBroadcastResponse[] }) {
  const [sent, setSent] = useState(first)
  const [slides, setSlides] = useState([blank])
  const [editing, setEditing] = useState<string>()
  const [asking, setAsking] = useState(false)
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState(false)
  const ready = slides.every(({ title, text }) => title.trim() && text.trim())
  const change = (at: number, part: Partial<BroadcastSlide>) =>
    setSlides(slides.map((slide, i) => (i === at ? { ...slide, ...part } : slide)))
  function clear() {
    setSlides([blank])
    setEditing(undefined)
  }
  async function save() {
    setAsking(false)
    setBusy(true)
    const result = await (
      editing ? updateBroadcast({ id: editing, slides }) : sendBroadcast({ slides })
    ).catch(() => null)
    setBusy(false)
    if (!result?.ok) return void toast.error('could not send. try again.')
    const saved = result.data
    setSent(editing ? sent.map(old => (old.id === saved.id ? saved : old)) : [saved, ...sent])
    toast(editing ? 'updated' : 'sent')
    clear()
  }
  return (
    <>
      <Block
        title={editing ? 'edit announcement' : 'new announcement'}
        note="opens once for everyone, for two weeks"
      >
        <div className="space-y-3">
          {slides.map((slide, i) => (
            <div key={i} className={card + ' space-y-3 !py-4'}>
              <div className="flex items-center gap-2">
                <input
                  aria-label={`title ${i + 1}`}
                  placeholder="title"
                  value={slide.title}
                  className={field + ' min-h-11 flex-1'}
                  onChange={event => change(i, { title: event.target.value })}
                />
                {slides.length > 1 && (
                  <button
                    className={iconButton}
                    aria-label={`remove page ${i + 1}`}
                    onClick={() => setSlides(slides.filter((_, at) => at !== i))}
                  >
                    <Trash size={17} />
                  </button>
                )}
              </div>
              <textarea
                aria-label={`text ${i + 1}`}
                placeholder="what’s new"
                rows={3}
                value={slide.text}
                className={field + ' block w-full resize-y'}
                onChange={event => change(i, { text: event.target.value })}
              />
              <input
                aria-label={`picture link ${i + 1}`}
                placeholder="picture link, or leave empty for a campus drawing"
                value={slide.image}
                className={field + ' min-h-11 w-full'}
                onChange={event => change(i, { image: event.target.value })}
              />
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {slides.length < 20 && (
            <button className="min-h-11 px-3" onClick={() => setSlides([...slides, blank])}>
              add a page
            </button>
          )}
          <span className="ml-auto flex gap-2">
            {editing && (
              <button className="min-h-11 px-3" onClick={clear}>
                cancel
              </button>
            )}
            <button
              className="min-h-11 px-3 disabled:opacity-50"
              disabled={!ready}
              onClick={() => setPreview(true)}
            >
              preview
            </button>
            <button
              className={primary}
              disabled={!ready || busy}
              onClick={() => (editing ? void save() : setAsking(true))}
            >
              <Busy on={busy}>{editing ? 'update' : 'send to everyone'}</Busy>
            </button>
          </span>
        </div>
      </Block>
      {sent.length > 0 && (
        <Block title="sent">
          <div className={card}>
            {sent.map(({ id, slides: pages, createdAt }) => (
              <div key={id} className="flex min-h-14 items-center">
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{pages[0]?.title}</span>
                  <span className="block text-sm text-muted-foreground">{dayName(createdAt)}</span>
                </span>
                <button
                  className={iconButton}
                  aria-label={`edit ${pages[0]?.title}`}
                  onClick={() => {
                    setEditing(id)
                    setSlides(pages)
                    document.querySelector('[data-mgmt]')?.scrollTo({ top: 0 })
                  }}
                >
                  <Pencil size={17} />
                </button>
                <Confirm
                  label="delete announcement"
                  icon={<Trash size={17} />}
                  action={async () => {
                    const result = await deleteBroadcast({ id })
                    if (!result.ok) throw new Error('not deleted')
                    setSent(sent => sent.filter(old => old.id !== id))
                    if (editing === id) clear()
                  }}
                >
                  nobody will see it again.
                </Confirm>
              </div>
            ))}
          </div>
        </Block>
      )}
      {asking && (
        <Sheet title="send to everyone?" close={() => setAsking(false)}>
          <p>it opens over the site for every person, once.</p>
          <div className="flex justify-end">
            <button className={primary} onClick={() => void save()}>
              send
            </button>
          </div>
        </Sheet>
      )}
      <BroadcastDialog isOpen={preview} onClose={() => setPreview(false)} payload={{ slides }} />
    </>
  )
}
