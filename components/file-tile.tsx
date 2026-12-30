import { Paper, X } from '@/components/icons'
import { imageUrl } from '@/lib/output-url'
import { OpenFile } from './file-link'

export interface TileFile {
  name: string
  contentType: string
  url?: string
  preview?: string
  size?: number
  progress?: number
}

const RADIUS = 11
const LENGTH = 2 * Math.PI * RADIUS

const sizeOf = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`

function kindOf({ name, contentType }: TileFile) {
  if (contentType === 'application/pdf') return 'PDF'
  if (contentType.startsWith('image/')) return 'image'
  return name.match(/\.(\w{1,5})$/)?.[1]?.toUpperCase() ?? 'file'
}

export function FileTile({ file, onRemove }: { file: TileFile; onRemove?: () => void }) {
  const picture = file.contentType.startsWith('image/')
    ? (file.preview ?? imageUrl(file.url))
    : undefined
  const busy = !file.url
  const body = picture ? (
    // oxlint-disable-next-line nextjs/no-img-element
    <img src={picture} alt={file.name} />
  ) : (
    <span className="file-paper">
      <strong title={file.name}>{file.name}</strong>
      <span>
        <Paper size={16} />
        {kindOf(file)}
        {file.size ? ` · ${sizeOf(file.size)}` : null}
      </span>
    </span>
  )
  return (
    <div
      role="listitem"
      className="file-tile"
      data-image={!!picture || undefined}
      data-busy={busy || undefined}
    >
      {file.url ? <OpenFile file={{ ...file, url: file.url }}>{body}</OpenFile> : body}
      {busy && (
        <div
          className="file-ring"
          role="progressbar"
          aria-label={`uploading ${file.name}`}
          aria-valuenow={Math.round((file.progress ?? 0) * 100)}
        >
          <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden>
            <circle cx="14" cy="14" r={RADIUS} />
            <circle
              cx="14"
              cy="14"
              r={RADIUS}
              strokeDasharray={LENGTH}
              strokeDashoffset={LENGTH * (1 - Math.max(0.06, file.progress ?? 0))}
            />
          </svg>
        </div>
      )}
      {onRemove && (
        <button
          type="button"
          className="file-remove"
          onClick={onRemove}
          aria-label={`remove ${file.name}`}
        >
          <X size={14} />
        </button>
      )}
    </div>
  )
}
