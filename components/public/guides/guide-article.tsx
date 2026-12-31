import Link from 'next/link'
import { PublicShell } from '@/components/public-shell'
import { Ask } from '@/components/public/ask'
import { Breadcrumbs, StructuredData } from '@/components/public/structured-data'
import { getGuide, type Guide, type GuideBlock, type GuideTextRun } from '@/lib/guides'
import { Contents } from './contents'
import { Bars, Curve, Days, Evening, Points, Split } from './figures'
import { GuideCards } from './guide-cards'
import { site } from '@/lib/link-preview'

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

const inlineLink =
  'text-foreground underline decoration-muted-foreground/50 underline-offset-4 transition-colors duration-150 hover:text-primary'

const pillLink =
  'inline-flex min-h-11 items-center rounded-2xl bg-background px-4 py-2.5 text-[0.9375rem] text-foreground shadow-lift transition-colors duration-150 hover:bg-popover'

function formatChecked(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number)
  return `${day} ${MONTHS[(month ?? 1) - 1]} ${year}`
}

function RichText({ content }: { content: string | readonly GuideTextRun[] }) {
  if (typeof content === 'string') return <>{content}</>
  return (
    <>
      {content.map((run, index) => {
        if (!run.href) return <span key={index}>{run.text}</span>
        if (run.href.startsWith('/')) {
          return (
            <Link key={index} href={run.href} className={inlineLink}>
              {run.text}
            </Link>
          )
        }
        return (
          <a
            key={index}
            href={run.href}
            target="_blank"
            rel="noopener noreferrer"
            className={inlineLink}
          >
            {run.text}
          </a>
        )
      })}
    </>
  )
}

function Block({ block }: { block: GuideBlock }) {
  switch (block.type) {
    case 'points':
      return <Points {...block} />
    case 'curve':
      return <Curve />
    case 'split':
      return <Split {...block} />
    case 'bars':
      return <Bars {...block} />
    case 'evening':
      return <Evening {...block} />
    case 'days':
      return <Days {...block} />
    case 'paragraph':
      return (
        <p className="text-pretty text-[1.0625rem] leading-[1.7] text-muted-foreground">
          <RichText content={block.content} />
        </p>
      )
    case 'terms':
      return (
        <dl className="grid gap-5">
          {block.items.map(([term, text]) => (
            <div key={term} className="grid gap-x-6 gap-y-1 sm:grid-cols-[9.5rem_1fr]">
              <dt className="text-pretty text-[1.0625rem] leading-[1.5]">{term}</dt>
              <dd className="text-pretty text-[1.0625rem] leading-[1.6] text-muted-foreground">
                {text}
              </dd>
            </div>
          ))}
        </dl>
      )
    case 'list': {
      const List = block.ordered ? 'ol' : 'ul'
      return (
        <List className="grid gap-3.5 text-pretty text-[1.0625rem] leading-[1.6] text-muted-foreground">
          {block.items.map((item, index) => (
            <li key={index} className="grid grid-cols-[1.75rem_1fr]">
              <span
                aria-hidden
                className={
                  block.ordered
                    ? 'text-foreground tabular-nums'
                    : 'mt-[.7em] h-1.5 w-1.5 rounded-full bg-primary'
                }
              >
                {block.ordered && index + 1}
              </span>
              <span>
                <RichText content={item} />
              </span>
            </li>
          ))}
        </List>
      )
    }
    case 'table':
      return (
        <div className="overflow-x-auto rounded-[24px] bg-background px-4 pb-3 pt-5 shadow-lift sm:px-7 sm:pb-5 sm:pt-6">
          <table className="w-full border-collapse text-left text-[clamp(.875rem,3.7vw,1.0625rem)] leading-snug tabular-nums">
            <thead>
              <tr>
                {block.headers.map(header => (
                  <th
                    key={header}
                    scope="col"
                    className="pb-2 pr-3 text-[.875rem] font-normal text-muted-foreground last:pr-0"
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map(row => (
                <tr key={row[0]}>
                  {row.map((cell, index) =>
                    index ? (
                      <td key={index} className="py-2.5 pr-3 align-top last:pr-0">
                        {cell}
                      </td>
                    ) : (
                      <th
                        key={index}
                        scope="row"
                        className="py-2.5 pr-3 align-top font-normal text-muted-foreground"
                      >
                        {cell}
                      </th>
                    )
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
  }
}

export function GuideArticle({ guide }: { guide: Guide }) {
  const path = `/guides/${guide.slug}`
  const related = guide.related.flatMap(slug => getGuide(slug) ?? [])
  const us = { '@type': 'Organization', name: 'the everything assistant', url: site }

  return (
    <PublicShell
      at={guide.at}
      title={guide.h1}
      above={
        <Link
          href="/guides"
          className="-ml-2.5 mb-2 inline-flex min-h-11 items-center rounded-xl px-2.5 text-[.9375rem] text-muted-foreground transition-colors duration-150 hover:text-foreground"
        >
          all guides
        </Link>
      }
      note={
        <span className="tabular-nums">
          checked <time dateTime={guide.checked}>{formatChecked(guide.checked)}</time>
        </span>
      }
    >
      <Breadcrumbs
        pages={[
          ['guides', '/guides'],
          [guide.h1, path],
        ]}
      />
      <StructuredData
        of={{
          '@type': 'Article',
          headline: guide.h1,
          description: guide.description,
          dateModified: guide.checked,
          url: site + path,
          author: us,
          publisher: us,
        }}
      />

      <dl className="flex flex-wrap gap-x-14 gap-y-7 max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-5">
        {guide.facts.map(([figure, label]) => (
          <div key={label} className="flex max-w-[13rem] flex-col-reverse justify-end">
            <dt className="mt-1.5 text-pretty text-[.9375rem] leading-snug text-muted-foreground">
              {label}
            </dt>
            <dd className="whitespace-nowrap text-[clamp(1.75rem,7.6vw,3rem)] font-light leading-none tracking-[-0.05em] tabular-nums">
              {figure}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-14 grid gap-x-20 lg:mt-20 lg:grid-cols-[17rem_minmax(0,44rem)]">
        <div>
          <Contents sections={guide.sections.map(({ id, heading }) => ({ id, heading }))} />
        </div>
        <article className="grid min-w-0 gap-14">
          {guide.sections.map(section => (
            <section key={section.id} id={section.id} className="grid scroll-mt-8 gap-5">
              <h2 className="text-balance text-[1.75rem] font-light leading-[1.15] tracking-[-0.035em]">
                {section.heading}
              </h2>
              {section.blocks.map((block, index) => (
                <Block key={index} block={block} />
              ))}
            </section>
          ))}

          <div className="grid gap-6">
            <div className="flex flex-wrap gap-2.5">
              {guide.tools.map(tool => (
                <Link key={tool.href} href={tool.href} className={pillLink}>
                  {tool.label}
                </Link>
              ))}
            </div>
            <Ask about={guide.about} questions={guide.questions} />
            <p className="text-pretty text-[.9375rem] leading-relaxed text-muted-foreground">
              <RichText content={guide.source} />
            </p>
          </div>
        </article>
      </div>

      <section aria-labelledby="related" className="mt-20">
        <h2 id="related" className="mb-5 text-[1.75rem] font-light tracking-[-0.035em]">
          related guides
        </h2>
        <GuideCards guides={related} />
      </section>
    </PublicShell>
  )
}
