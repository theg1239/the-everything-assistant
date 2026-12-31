import { GeneralCard, ResultTable } from './general-card'
import type { Records } from './records'

export function Placements({ data }: { data: Records }) {
  const { rows, tables } = data
  const value = (title: string) => rows.find(row => row.title === title)?.value
  const offers = value('total offers')
  if (!offers) return <GeneralCard data={data} />
  const about = rows.find(row => !row.value)?.title
  const count = Number(offers).toLocaleString('en-IN')
  const companies = value('companies')
  const pay = ['highest', 'average', 'median'].flatMap(name => {
    const ctc = value(name + ' ctc')
    return ctc ? [{ name, lpa: Number.parseFloat(ctc) }] : []
  })
  return (
    <div className="px-4 pb-1 pt-3">
      {!!pay.length && (
        <dl className="grid grid-cols-3 gap-3 pb-4">
          {pay.map(({ name, lpa }) => (
            <div key={name}>
              <dt className="text-[.8125rem] text-muted-foreground">{name}</dt>
              <dd className="text-[1.625rem] leading-tight tracking-tight">
                {lpa} <span className="text-[.8125rem] tracking-normal">LPA</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
      <p className="pb-2 text-[.8125rem] text-muted-foreground">
        {count} {offers === '1' ? 'offer' : 'offers'}
        {companies && companies !== '1' && ` from ${companies} companies`}
        {about && ' · ' + about}
      </p>
      {tables?.map((table, i) => (
        <div key={i} className="border-t border-foreground/[.08]">
          <ResultTable table={table} />
        </div>
      ))}
    </div>
  )
}
