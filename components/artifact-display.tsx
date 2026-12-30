'use client'

import { lazy, Suspense } from 'react'
import { useHydrationSafeField } from '@/lib/hydration-safe'
import { GeneralCard } from './artifacts/general-card'
import { PaperList, Syllabi } from './artifacts/paper-list'
import type { Result } from './artifacts/results'

const Workflow = lazy(() =>
  import('./vtop-workflow-card').then(m => ({ default: m.VTOPWorkflowCard }))
)
const Planner = lazy(() => import('./artifacts/ffcs-artifact'))
const Downloads = lazy(() => import('./artifacts/downloads'))
const Attendance = lazy(() =>
  import('./artifacts/attendance').then(m => ({ default: m.Attendance }))
)

export type ArtifactDisplayProps = {
  result: Result
  onLoginClick?: () => void
  onPlacementSearch?: (company: string) => void
  maximizedItem?: unknown
  setMaximizedItem?: (item: unknown) => void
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

function Content({ result, onLoginClick, onPlacementSearch }: ArtifactDisplayProps) {
  switch (result.type) {
    case 'papers':
      return <PaperList data={result.data} />
    case 'syllabus':
      return <Syllabi items={result.data} />
    case 'attendance':
      return <Attendance courses={result.data} />
    case 'workflow':
      return (
        <div className="[container-type:inline-size] [&>div]:rounded-[20px] [&>div]:px-[min(1rem,5%)] [&>div]:border-0 [&>div]:bg-popover [&_button]:min-h-11 [&_form]:flex-wrap [&_input]:min-h-11 [&_input]:min-w-0 [&_input]:px-[min(.375rem,3cqw)] [&_input[type=date]]:text-[length:min(.875rem,9cqw)] [&_button]:whitespace-normal [&_button]:h-auto [&_button]:py-2 [&_div]:flex-wrap">
          <Workflow data={result.data} />
        </div>
      )
    case 'planner':
      return <Planner />
    case 'placements':
      return (
        <>
          {onPlacementSearch && <CompanySearch onSearch={onPlacementSearch} />}
          <GeneralCard data={result.data} />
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

export function ArtifactDisplay(props: ArtifactDisplayProps) {
  const { result } = props
  const downloads = 'downloads' in result && result.downloads
  const filesOnly =
    downloads &&
    result.type === 'records' &&
    !result.data.rows.length &&
    !('tables' in result.data && result.data.tables?.length)
  return (
    <div className="mt-2 min-w-0 rounded-[20px] bg-popover text-popover-foreground shadow-lift tabular-nums [overflow-wrap:anywhere]">
      <Suspense
        fallback={
          <p role="status" className="p-4 text-sm">
            loading result
          </p>
        }
      >
        {!filesOnly && <Content {...props} />}
        {downloads && <Downloads data={downloads} />}
      </Suspense>
    </div>
  )
}
