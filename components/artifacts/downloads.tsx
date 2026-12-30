import { z } from 'zod'
import { webUrl } from '@/lib/output-url'
import { formatBytes, vtopFileSchema, vtopBundleSchema, vtopLinkSchema } from '@/lib/vtop-proxy'
import { Download } from '@/components/icons'

const schema = z.object({
  files: z.array(vtopFileSchema.nullable().catch(null)),
  bundle: vtopBundleSchema.optional().catch(undefined),
  links: z.array(vtopLinkSchema.nullable().catch(null)),
})
export default function Downloads({ data }: { data: unknown }) {
  const { files, bundle, links } = schema.parse(data)
  const valid = files.filter(f => f !== null).filter(f => webUrl(f.url))
  const sources = links.filter(l => l !== null).filter(l => webUrl(l.url))
  return (
    <div className="divide-y divide-border px-4 text-sm">
      {valid.map(file => (
        <div key={file.id} className="flex flex-wrap items-center gap-x-3 py-2">
          <span className="min-w-0 flex-1 basis-36">
            {file.name}
            <small className="block text-[.8125rem] text-muted-foreground">
              {formatBytes(file.size)}
            </small>
          </span>
          {file.contentType === 'application/pdf' && (
            <a
              className="inline-flex min-h-11 min-w-11 items-center text-primary"
              href={file.url + (file.url.includes('?') ? '&' : '?') + 'inline=1'}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={'open ' + file.name}
            >
              open
            </a>
          )}
          <a
            className="grid size-11 place-items-center text-primary"
            href={file.url}
            download={file.name}
            rel="noopener noreferrer"
            aria-label={'download ' + file.name}
          >
            <Download size={18} aria-hidden />
          </a>
        </div>
      ))}
      {bundle && webUrl(bundle.url) && valid.length > 1 && (
        <a
          className="flex min-h-11 items-center text-primary"
          href={bundle.url}
          download={bundle.name}
          rel="noopener noreferrer"
        >
          download all ({bundle.count})
        </a>
      )}
      {sources.map((link, i) => (
        <a
          key={i}
          className="flex min-h-11 items-center text-primary"
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {link.label}
        </a>
      ))}
      <p className="py-2 text-[.8125rem] text-muted-foreground">
        {valid.length
          ? 'links expire after about an hour'
          : !sources.length
            ? 'no files available'
            : null}
      </p>
    </div>
  )
}
