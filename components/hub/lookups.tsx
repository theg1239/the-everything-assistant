'use client'

import { useEffect, useState } from 'react'
import { Facade } from '@/components/buildings'
import { loadPersonalHubState, refreshVTOPSnapshotAction } from '@/app/actions/hub'
import type { HubVTOPCommand, PersonalHubSnapshot } from '@/types/hub'
import { Finder, type OwnCourse } from './finder'
import { Mess } from './mess'
import VTOPPanel, { type Failed } from './panels/vtop-panel'
import { ResultBottomSheet } from './result-bottom-sheet'

const names = ['past papers', 'syllabi', 'faculty', 'mess menu', 'placements', 'VTOP'] as const
export type Tool = (typeof names)[number]

export default function Lookups({
  tool,
  open,
  courses,
  linked,
  link,
  ask,
}: {
  tool?: Tool
  open: (tool: Tool) => void
  courses: OwnCourse[]
  linked: boolean
  link: () => void
  ask: (text: string) => void
}) {
  const [saved, setSaved] = useState<PersonalHubSnapshot[]>([])
  const [viewer, show] = useState<PersonalHubSnapshot>()
  const [busy, setBusy] = useState<HubVTOPCommand>()
  const [failed, setFailed] = useState<Failed>()
  const [error, setError] = useState('')
  useEffect(() => {
    if (tool !== 'VTOP' || !linked) return
    let active = true
    loadPersonalHubState()
      .then(r => {
        if (!active) return
        if (r.ok) setSaved(r.data.snapshots)
        else setError('couldn’t load saved results')
      })
      .catch(() => setError('couldn’t load saved results'))
    return () => {
      active = false
    }
  }, [tool, linked])
  async function run(command: HubVTOPCommand) {
    setBusy(command)
    setFailed(undefined)
    try {
      const result = await refreshVTOPSnapshotAction(command)
      if (!result.ok) {
        if (result.requiresCredentials) return link()
        return setFailed({ command, text: result.error })
      }
      setSaved(old => [result.snapshot, ...old.filter(row => row.command !== command)])
      show(result.snapshot)
    } catch {
      setFailed({ command, text: 'couldn’t refresh this result' })
    } finally {
      setBusy(undefined)
    }
  }
  if (!tool)
    return (
      <div className="grid grid-cols-3 gap-x-3 gap-y-4 [--tall:3.75rem] sm:[--tall:4.5rem]">
        {names.map(name => (
          <button
            key={name}
            type="button"
            className="group text-sm font-medium transition-colors hover:text-primary active:text-primary"
            onClick={() => open(name)}
          >
            <span className="flex justify-center border-b border-primary/40 transition-colors group-hover:border-primary">
              <Facade name={name} />
            </span>
            <span className="block py-2.5">{name}</span>
          </button>
        ))}
      </div>
    )
  return (
    <div className="space-y-4">
      {error && <p role="alert">{error}</p>}
      {tool === 'mess menu' ? (
        <Mess />
      ) : tool !== 'VTOP' ? (
        <Finder name={tool} courses={courses} />
      ) : (
        <VTOPPanel
          linked={linked}
          onLink={link}
          busy={busy}
          failed={failed}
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
