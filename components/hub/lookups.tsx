'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { ArrowLeft } from '@/components/icons'
import {
  loadPersonalHubState,
  refreshVTOPSnapshotAction,
  runHubToolAction,
} from '@/app/actions/hub'
import type { HubVTOPCommand, PersonalHubSnapshot } from '@/types/hub'
import { Entry, iconButton } from '../settings/controls'
import { HubToolProvider, type HubToolExecutor } from './hub-tools-context'
import VTOPPanel from './panels/vtop-panel'
import { ResultBottomSheet } from './result-bottom-sheet'

const tools = {
  'past papers': dynamic(() => import('./panels/past-papers-panel')),
  'mess menu': dynamic(() => import('./panels/mess-menu-panel')),
  placements: dynamic(() => import('./panels/placement-panel')),
  faculty: dynamic(() => import('./panels/faculty-panel')),
  syllabi: dynamic(() => import('./panels/syllabi-panel')),
}
const execute: HubToolExecutor = async (name, args) => {
  const result = await runHubToolAction(name, args)
  if (result.ok) return result.data
  if (result.code === 'invalid')
    throw new Error(name === 'getMessMenu' ? 'choose a valid date' : 'check your search fields')
  throw new Error(result.code === 'limited' ? 'try again later' : 'could not load results')
}

export default function Lookups({
  linked,
  link,
  ask,
}: {
  linked: boolean
  link: () => void
  ask: (text: string) => void
}) {
  const [tool, open] = useState<keyof typeof tools | 'vtop'>()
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
        {(Object.keys(tools) as (keyof typeof tools)[]).map(name => (
          <Entry key={name} onClick={() => open(name)}>
            {name}
          </Entry>
        ))}
      </div>
    )
  const Panel = tool === 'vtop' ? null : tools[tool]
  return (
    <div className="[&_button]:min-h-11 [&_input]:text-base">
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
      {error && <p role="alert">{error}</p>}
      {Panel ? (
        <HubToolProvider value={execute}>
          <Panel />
        </HubToolProvider>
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
