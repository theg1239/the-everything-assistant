import { Thinking } from '@/components/ui/pending'
import { Entry, primary } from '@/components/settings/controls'
import type { HubVTOPCommand, PersonalHubSnapshot } from '@/types/hub'
import { timestamp } from '../schedule'

import { listHubCapabilities } from '@/lib/hub/capabilities'

const elsewhere = ['sync', 'syllabus', 'course-page', 'course-page-archive']
const commands = listHubCapabilities().filter(
  item => !elsewhere.includes(item.command) && item.command === item.cliCommand
)

export type Failed = { command: HubVTOPCommand; text: string }

interface Props {
  linked: boolean
  busy?: HubVTOPCommand
  failed?: Failed
  onLink: () => void
  run: (command: HubVTOPCommand) => void
  snapshots: PersonalHubSnapshot[]
  show: (snapshot: PersonalHubSnapshot) => void
}

export default function VTOPPanel({ linked, busy, failed, onLink, run, snapshots, show }: Props) {
  if (!linked)
    return (
      <button className={primary} onClick={onLink}>
        link VTOP
      </button>
    )
  return (
    <>
      <h2 className="text-lg font-semibold">saved results</h2>
      {!snapshots.length && <p className="py-3 text-muted-foreground">no saved results</p>}
      <div className="divide-y divide-border">
        {snapshots.map(snapshot => (
          <Entry key={snapshot.command} onClick={() => show(snapshot)}>
            <span>
              {snapshot.title}
              <small className="block text-muted-foreground">
                {timestamp(new Date(snapshot.fetchedAt))}
              </small>
            </span>
          </Entry>
        ))}
      </div>
      <h2 className="mb-2 mt-6 text-lg font-semibold">refresh from VTOP</h2>
      <div className="divide-y divide-border">
        {commands.map(({ command: key, title }) => (
          <Entry key={key} disabled={!!busy} onClick={() => run(key)}>
            <span>
              {title.toLowerCase()}
              {busy === key && (
                <small className="block">
                  <Thinking>reading from VTOP</Thinking>
                </small>
              )}
              {failed?.command === key && (
                <small role="alert" className="block text-muted-foreground">
                  {failed.text}
                </small>
              )}
            </span>
          </Entry>
        ))}
      </div>
    </>
  )
}
