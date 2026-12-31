'use client'

import { Download } from '@/components/icons'
import { readFileName } from '@/lib/file-name'
import { webUrl } from '@/lib/output-url'
import { formatBytes, type VtopFile } from '@/lib/vtop-schema'
import { OpenFile } from './file-link'
import { PaperDrawing } from './paper-row'

export function FileRow({ file }: { file: VtopFile }) {
  const url = webUrl(file.url)
  if (!url) return null
  const { title, module, type } = readFileName(file.name)
  return (
    <div className="flex items-center gap-1 border-t border-foreground/[.07] pl-5 pr-2 first:border-0">
      <OpenFile
        file={{ ...file, url, name: title }}
        download={file.name}
        className="flex min-w-0 flex-1 items-center gap-4 py-3 text-left hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      >
        <PaperDrawing />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[.9375rem] font-medium leading-snug">{title}</span>
          <span className="mt-0.5 block text-[.8125rem] text-muted-foreground">
            {[module && 'module ' + module, type, formatBytes(file.size)]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </span>
      </OpenFile>
      <a
        href={url}
        download={file.name}
        rel="noopener noreferrer"
        aria-label={'download ' + title}
        className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-foreground/[.08] hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      >
        <Download size={18} aria-hidden />
      </a>
    </div>
  )
}
