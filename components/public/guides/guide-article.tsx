import Link from 'next/link'
import { PublicShell, publicTitle } from '@/components/public-shell'
import { Breadcrumbs, StructuredData } from '@/components/public/structured-data'
import { getGuide, type Guide, type GuideBlock, type GuideTextRun } from '@/lib/guides'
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
  if (block.type === 'paragraph') {
    return (
      <p className="text-pretty text-[1.0625rem] leading-[1.7] text-muted-foreground">
        <RichText content={block.content} />
      </p>
    )
  }

  if (block.type === 'list') {
    const ListTag = block.ordered ? 'ol' : 'ul'
    return (
      <ListTag
        className={
          'space-y-2.5 pl-5 text-pretty text-[1.0625rem] leading-[1.65] text-muted-foreground ' +
          (block.ordered ? 'list-decimal' : 'list-disc')
        }
      >
        {block.items.map((item, index) => (
          <li key={index}>
            <RichText content={item} />
          </li>
        ))}
      </ListTag>
    )
  }

  return (
    <div className="overflow-x-auto rounded-[20px] bg-background px-3 py-3 shadow-lift sm:px-5 sm:py-4">
      <table className="w-full border-collapse text-left text-[0.9375rem] leading-snug tabular-nums">
        <thead>
          <tr>
            {block.headers.map(header => (
              <th
                key={header}
                scope="col"
                className="pb-2.5 pr-3 text-[0.8125rem] font-normal text-muted-foreground first:pl-2 last:pr-2"
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.rows.map((row, rowIndex) => (
            <tr key={rowIndex} className={rowIndex % 2 === 1 ? 'bg-secondary/45' : undefined}>
              {row.map((cell, cellIndex) => (
                <td
                  key={cellIndex}
                  className={
                    'py-2 pr-3 align-top first:pl-2 last:pr-2 ' +
                    (cellIndex === 0 ? 'text-foreground ' : 'text-muted-foreground ') +
                    (rowIndex % 2 === 1 ? 'first:rounded-l-lg last:rounded-r-lg' : '')
                  }
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function GuideArticle({ guide }: { guide: Guide }) {
  const path = `/guides/${guide.slug}`
  const relatedGuides = guide.related
    .map(slug => getGuide(slug))
    .filter((item): item is Guide => item !== undefined)

  return (
    <PublicShell>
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
          author: {
            '@type': 'Organization',
            name: 'the everything assistant',
            url: site,
          },
          publisher: {
            '@type': 'Organization',
            name: 'the everything assistant',
            url: site,
          },
        }}
      />

      <article className="mx-auto max-w-[38rem]">
        <nav aria-label="breadcrumb" className="mb-5">
          <Link
            href="/guides"
            className="-ml-2 inline-flex min-h-11 items-center rounded-xl px-2 text-[0.9375rem] text-muted-foreground transition-colors duration-150 hover:text-foreground"
          >
            all guides
          </Link>
        </nav>

        <header>
          <h1 className={publicTitle}>{guide.h1}</h1>
          <p className="mt-4 text-[0.875rem] text-muted-foreground tabular-nums">
            checked <time dateTime={guide.checked}>{formatChecked(guide.checked)}</time>
          </p>
        </header>

        <div className="mt-12 space-y-12">
          {guide.sections.map(section => (
            <section key={section.id} id={section.id} className="space-y-4">
              <h2 className="text-balance text-[1.375rem] font-light leading-snug tracking-[-0.03em] text-foreground">
                {section.heading}
              </h2>
              {section.blocks.map((block, index) => (
                <Block key={index} block={block} />
              ))}
            </section>
          ))}
        </div>

        <p className="mt-12 text-pretty text-[0.9375rem] leading-relaxed text-muted-foreground">
          <RichText content={guide.source} />
        </p>

        {guide.tools.length > 0 && (
          <section aria-label="matching tools" className="mt-12 space-y-3">
            <h2 className="text-[1.125rem] font-light tracking-[-0.02em] text-foreground">
              tools for this
            </h2>
            <div className="flex flex-wrap gap-3">
              {guide.tools.map(tool => (
                <Link key={tool.href} href={tool.href} className={pillLink}>
                  {tool.label}
                </Link>
              ))}
            </div>
          </section>
        )}

        {relatedGuides.length > 0 && (
          <section aria-label="related guides" className="mt-10 space-y-3">
            <h2 className="text-[1.125rem] font-light tracking-[-0.02em] text-foreground">
              related guides
            </h2>
            <div className="flex flex-wrap gap-3">
              {relatedGuides.map(related => (
                <Link key={related.slug} href={`/guides/${related.slug}`} className={pillLink}>
                  {related.h1}
                </Link>
              ))}
            </div>
          </section>
        )}
      </article>
    </PublicShell>
  )
}
