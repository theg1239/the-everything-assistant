import { Entry, primary } from '@/components/settings/controls'
import type { HubVTOPCommand, PersonalHubSnapshot } from '@/types/hub'
import { timestamp } from '../schedule'

const commands = {
  profile: 'profile',
  attendance: 'attendance',
  timetable: 'timetable',
  marks: 'marks',
  grades: 'grades',
  cgpa: 'CGPA',
  exams: 'exam schedule',
  receipts: 'fee receipts',
  'library-dues': 'library dues',
  hostel: 'hostel info',
  da: 'digital assignments',
  'course-page': 'course materials',
  leave: 'leave status',
  msg: 'messages',
} satisfies Partial<Record<HubVTOPCommand, string>>

interface Props {
  linked: boolean
  busy: boolean
  onLink: () => void
  run: (command: HubVTOPCommand) => void
  snapshots: PersonalHubSnapshot[]
  show: (snapshot: PersonalHubSnapshot) => void
}

export default function VTOPPanel({ linked, busy, onLink, run, snapshots, show }: Props) {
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
      <h2 className="mb-2 mt-6 text-lg font-semibold">
        {busy ? 'refreshing…' : 'refresh from VTOP'}
      </h2>
      <div className="divide-y divide-border">
        {(Object.keys(commands) as (keyof typeof commands)[]).map(key => (
          <Entry key={key} disabled={busy} onClick={() => run(key)}>
            {commands[key]}
          </Entry>
        ))}
      </div>
    </>
  )
}
