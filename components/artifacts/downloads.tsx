import { z } from 'zod'
import { webUrl } from '@/lib/output-url'
import { vtopFileSchema, vtopBundleSchema, vtopLinkSchema } from '@/lib/vtop-schema'
import { FileLink } from '@/components/file-link'
import { FileRow } from '@/components/file-row'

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
    <div className="text-sm">
      {valid.map(file => (
        <FileRow key={file.id} file={file} />
      ))}
      {bundle && webUrl(bundle.url) && valid.length > 1 && (
        <a
          className="flex min-h-11 items-center border-t border-foreground/[.07] px-5 text-primary first:border-0"
          href={bundle.url}
          download={bundle.name}
          rel="noopener noreferrer"
        >
          download all ({bundle.count})
        </a>
      )}
      {sources.map((link, i) => (
        <FileLink
          key={i}
          className="flex min-h-11 items-center border-t border-foreground/[.07] px-5 text-primary first:border-0"
          href={link.url}
          title={link.label}
        >
          {link.label}
        </FileLink>
      ))}
      <p className="border-t border-foreground/[.07] px-5 py-3 text-[.8125rem] text-muted-foreground">
        {valid.length
          ? 'links expire after about an hour'
          : !sources.length
            ? 'no files available'
            : null}
      </p>
    </div>
  )
}
