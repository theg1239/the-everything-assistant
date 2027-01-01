'use client'

import { useReplaced } from '@/contexts/vtop-context'
import { asRecord, readString } from './narrow'
import { useHydrationSafeField } from '@/lib/hydration-safe'
import { Attendance } from './artifacts/attendance'
import Downloads from './artifacts/downloads'
import { GeneralCard } from './artifacts/general-card'
import PlannedWeek from './artifacts/planned-week'
import { Placements } from './artifacts/placements'
import { PaperList, Syllabi } from './artifacts/paper-list'
import type { Result } from './artifacts/results'
import { VTOPWorkflowCard } from './vtop-workflow-card'

export type ArtifactDisplayProps = {
  result: Result
  title?: string
  onLoginClick?: () => void
  onPlacementSearch?: (company: string) => void
}

function CompanySearch({ onSearch }: { onSearch: (company: string) => void }) {
  const { id, value, setValue } = useHydrationSafeField()
  return (
    <form
      className="flex flex-wrap gap-2 px-4 pt-3 text-sm"
      onSubmit={e => {
        e.preventDefault()
        if (value.trim()) onSearch(value.trim())
      }}
    >
      <input
        id={id}
        className="min-h-11 min-w-0 flex-1 basis-36 rounded-xl bg-well px-3 shadow-press"
        aria-label="company name"
        placeholder="company name"
        type="search"
        value={value}
        onChange={e => setValue(e.target.value)}
      />
      <button className="min-h-11 px-2 font-medium text-primary" type="submit">
        search
      </button>
    </form>
  )
}

export function ArtifactContent({ result, onLoginClick, onPlacementSearch }: ArtifactDisplayProps) {
  switch (result.type) {
    case 'papers':
      return <PaperList data={result.data} />
    case 'syllabus':
      return <Syllabi items={result.data} />
    case 'attendance':
      return <Attendance courses={result.data} />
    case 'workflow':
      return <VTOPWorkflowCard data={result.data} />
    case 'planner':
      return <PlannedWeek plan={result.data} />
    case 'placements':
      return (
        <>
          {onPlacementSearch && <CompanySearch onSearch={onPlacementSearch} />}
          <Placements data={result.data} />
        </>
      )
    case 'login':
      return (
        <div className="flex flex-wrap items-center justify-between gap-x-3 px-4 py-2 text-sm">
          <span>
            {result.data === 'auth_rejected'
              ? 'VTOP sign-in failed'
              : 'link VTOP to see your records'}
          </span>
          {onLoginClick && (
            <button
              type="button"
              className="min-h-11 px-2 font-medium text-primary"
              onClick={onLoginClick}
            >
              {result.data === 'auth_rejected' ? 'retry login' : 'link VTOP'}
            </button>
          )}
        </div>
      )
    case 'images':
      return (
        <div className="space-y-3 p-4">
          {result.data.map((img, i) => {
            const src = 'data:' + img.mimeType + ';base64,' + img.base64
            return (
              <a
                key={i}
                className="block text-sm text-primary"
                href={src}
                download={'image-' + (i + 1) + '.' + img.mimeType.split('/')[1]}
              >
                <img alt={'generated image ' + (i + 1)} src={src} className="rounded-xl" />
                <span className="flex min-h-11 items-center">download image</span>
              </a>
            )
          })}
        </div>
      )
    case 'error':
    case 'records':
    case 'general':
      return <GeneralCard data={result.data} />
  }
}

const needsTitle = (result: Result) =>
  result.type === 'attendance' ||
  (result.type === 'syllabus' && result.data.length > 1) ||
  ((result.type === 'records' || result.type === 'placements') &&
    result.data.rows.length + (result.data.tables?.length ?? 0) > 1)

export function ArtifactDisplay(props: ArtifactDisplayProps) {
  const { result, title } = props
  const task = result.type === 'workflow' ? asRecord(result.data) : null
  const replaced = useReplaced(readString(task?.taskId) ?? '', readString(task?.toolCallId) ?? '')
  if (replaced) return null
  const downloads = 'downloads' in result && result.downloads
  const filesOnly =
    downloads &&
    result.type === 'records' &&
    !result.data.rows.length &&
    !('tables' in result.data && result.data.tables?.length)
  return (
    <div
      className={
        'artifact mt-2 min-w-0 bg-popover text-popover-foreground shadow-lift tabular-nums [overflow-wrap:anywhere] ' +
        (result.type === 'workflow' ? 'max-w-[30rem] rounded-[26px]' : 'rounded-[20px]')
      }
    >
      {title && needsTitle(result) && (
        <h3 className="px-4 pt-4 pb-1 text-[1.3125rem] leading-tight font-semibold tracking-tight">
          {title}
        </h3>
      )}
      {!filesOnly && <ArtifactContent {...props} />}
      {downloads && <Downloads data={downloads} />}
    </div>
  )
}
