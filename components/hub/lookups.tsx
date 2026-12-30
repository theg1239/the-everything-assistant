'use client'

import { useEffect, useState } from 'react'
import { ArrowLeft } from '@/components/icons'
import { loadPersonalHubState, refreshVTOPSnapshotAction } from '@/app/actions/hub'
import type { HubVTOPCommand, PersonalHubSnapshot } from '@/types/hub'
import { Entry, iconButton } from '../settings/controls'
import { Finder } from './finder'
import { Mess } from './mess'
import VTOPPanel from './panels/vtop-panel'
import { ResultBottomSheet } from './result-bottom-sheet'

const names = ['past papers', 'mess menu', 'syllabi', 'faculty', 'placements'] as const
export type Tool = (typeof names)[number]

export default function Lookups({
  start,
  courses,
  linked,
  link,
  ask,
}: {
  start?: Tool
  courses: string[]
  linked: boolean
  link: () => void
  ask: (text: string) => void
}) {
  const [tool, open] = useState<Tool | 'vtop' | undefined>(start)
  const [saved, setSaved] = useState<PersonalHubSnapshot[]>([])
  const [viewer, show] = useState<PersonalHubSnapshot>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (tool !== 'vtop' || !linked) return
    let active = true
    loadPersonalHubState()
      .then(r => {
        if (!active) return
        if (r.ok) setSaved(r.data.snapshots)
        else setError('could not load saved results')
      })
      .catch(() => setError('could not load saved results'))
    return () => {
      active = false
    }
  }, [tool, linked])
  async function run(command: HubVTOPCommand) {
    setBusy(true)
    setError('')
    try {
      const result = await refreshVTOPSnapshotAction(command)
      if (!result.ok) {
        if (result.requiresCredentials) return link()
        return setError('could not refresh this result')
      }
      setSaved(old => [result.snapshot, ...old.filter(row => row.command !== command)])
      show(result.snapshot)
    } catch {
      setError('could not refresh this result')
    } finally {
      setBusy(false)
    }
  }
  if (!tool)
    return (
      <div className="divide-y divide-border">
        <Entry onClick={() => open('vtop')}>VTOP</Entry>
        {names.map(name => (
          <Entry key={name} onClick={() => open(name)}>
            {name}
          </Entry>
        ))}
      </div>
    )
  return (
    <div className="space-y-4">
      {!start && (
        <button
          className={iconButton}
          aria-label="back to lookups"
          onClick={() => {
            open(undefined)
            setError('')
          }}
        >
          <ArrowLeft size={18} />
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {tool === 'mess menu' ? (
        <Mess />
      ) : tool !== 'vtop' ? (
        <Finder name={tool} courses={courses} />
      ) : (
        <VTOPPanel
          linked={linked}
          onLink={link}
          busy={busy}
          run={run}
          snapshots={saved}
          show={show}
        />
      )}
      {viewer && (
        <ResultBottomSheet result={viewer} onClose={() => show(undefined)} onShare={ask} />
      )}
    </div>
  )
}
