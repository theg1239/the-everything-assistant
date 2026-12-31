import { useState } from 'react'
import { GeneralCard, ResultTable } from './general-card'

const ROWS = 10
const ruled = /[│|]/
const rule = /^[\s─━═┌┬┐├┼┤└┴┘╭╮╰╯+|│-]*$/

const cellsOf = (line: string) =>
  line
    .replace(/^\s*[│|]|[│|]\s*$/g, '')
    .split(ruled)
    .map(cell => cell.trim())

export function Lines({ text }: { text: string }) {
  const [all, setAll] = useState(false)
  const lines = text.split('\n').filter(line => !rule.test(line))
  if (lines.length > 1 && lines.every(line => ruled.test(line))) {
    const [headers = [], ...rows] = lines.map(cellsOf)
    return (
      <div className="px-5">
        <ResultTable table={{ headers, rows }} />
      </div>
    )
  }
  const rest = lines.length - ROWS
  const shown = !all && rest > 2 ? lines.slice(0, ROWS) : lines
  const rows = shown.map(line => {
    const [title = '', ...others] = line.split(' · ')
    return { title, detail: others.join(' · ') }
  })
  return (
    <div className="px-1 pb-1">
      <GeneralCard data={{ rows }} />
      {shown.length < lines.length && (
        <button
          type="button"
          className="min-h-12 px-4 text-sm text-primary"
          onClick={() => setAll(true)}
        >
          show {rest} more
        </button>
      )}
    </div>
  )
}
